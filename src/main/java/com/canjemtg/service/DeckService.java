package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.DeckDtos.DeckCardCategoryRequest;
import com.canjemtg.dto.DeckDtos.DeckCardChangeRequest;
import com.canjemtg.dto.DeckDtos.DeckCardDto;
import com.canjemtg.dto.DeckDtos.DeckCreateRequest;
import com.canjemtg.dto.DeckDtos.DeckDto;
import com.canjemtg.dto.DeckDtos.DeckGroupDto;
import com.canjemtg.dto.DeckDtos.DeckImportRequest;
import com.canjemtg.dto.DeckDtos.DeckImportResultDto;
import com.canjemtg.dto.DeckDtos.DeckTokenDto;
import com.canjemtg.dto.DeckDtos.DeckUpdateRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.DeckCard;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.InventoryItemRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class DeckService {

    private static final String CAT_CREATURES = "Criaturas";
    private static final String CAT_SPELLS = "Instantáneos / Conjuros";
    private static final String CAT_ARTIFACTS_ENCHANTMENTS = "Artefactos / Encantamientos";
    private static final String CAT_LANDS = "Tierras";

    private static final List<String> STANDARD_CATEGORIES = List.of(
            CAT_CREATURES,
            CAT_SPELLS,
            CAT_ARTIFACTS_ENCHANTMENTS,
            CAT_LANDS
    );

    private static final Map<String, String> VALID_FORMATS = Map.of(
            "commander", "Commander",
            "modern", "Modern",
            "standard", "Standard",
            "pioneer", "Pioneer",
            "legacy", "Legacy",
            "pauper", "Pauper"
    );

    private static final Set<String> SECTION_HEADERS = Set.of(
            "deck", "sideboard", "commander"
    );

    private static final Pattern DECK_LINE_PATTERN =
            Pattern.compile("^(\\d+)\\s*[xX]?\\s+(.+)$");
    private static final Pattern SET_AND_COLLECTOR_PATTERN =
            Pattern.compile("^(.*?)\\s+\\(([A-Za-z0-9]{2,6})\\)(?:\\s+[A-Za-z0-9\\-★]+)?\\s*$");
    private static final Pattern ARCHIDEKT_CAT_PATTERN =
            Pattern.compile("\\[([^\\]]+)\\]");

    private final DeckRepository deckRepository;
    private final CardRepository cardRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final AuthService authService;
    private final ScryfallService scryfallService;

    @Transactional(readOnly = true)
    public List<DeckTokenDto> getDeckTokens(Long deckId, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));
        List<Card> uniqueCards = deck.getCards().stream()
                .map(DeckCard::getCard)
                .filter(c -> c != null)
                .toList();
        return scryfallService.fetchTokensForCards(uniqueCards);
    }

    @Transactional
    public DeckDto addMissingToInventory(Long deckId, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));

        OwnedMaps ownedMaps = computeOwnedMaps(user);
        List<InventoryItem> existingItems = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        Map<Long, InventoryItem> nmItemByCardId = new HashMap<>();
        for (InventoryItem item : existingItems) {
            if (item.getCard() != null && "NM".equalsIgnoreCase(item.getConditionGrade())) {
                nmItemByCardId.putIfAbsent(item.getCard().getId(), item);
            }
        }

        Map<String, Integer> remainingOwnedByName = new HashMap<>(ownedMaps.byCardName());
        for (DeckCard dc : deck.getCards()) {
            Card card = dc.getCard();
            if (card == null || dc.getQuantity() == null || dc.getQuantity() <= 0) {
                continue;
            }
            String nameKey = card.getName() != null ? card.getName().trim().toLowerCase(Locale.ROOT) : "";
            int availableOwned = !nameKey.isEmpty()
                    ? remainingOwnedByName.getOrDefault(nameKey, 0)
                    : ownedMaps.byCardId().getOrDefault(card.getId(), 0);
            int used = Math.min(availableOwned, dc.getQuantity());
            if (!nameKey.isEmpty() && used > 0) {
                remainingOwnedByName.put(nameKey, Math.max(0, availableOwned - used));
            }
            int missing = Math.max(0, dc.getQuantity() - used);
            if (missing <= 0) {
                continue;
            }
            InventoryItem existingNm = nmItemByCardId.get(card.getId());
            if (existingNm != null) {
                existingNm.setQuantity(Math.min(999, (existingNm.getQuantity() != null ? existingNm.getQuantity() : 0) + missing));
                inventoryItemRepository.save(existingNm);
            } else {
                BigDecimal unitPrice = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
                InventoryItem created = new InventoryItem(user, card, Math.min(999, missing), "NM", unitPrice);
                InventoryItem saved = inventoryItemRepository.save(created);
                nmItemByCardId.put(card.getId(), saved);
            }
            ownedMaps.byCardId().merge(card.getId(), missing, Integer::sum);
            if (!nameKey.isEmpty()) {
                ownedMaps.byCardName().merge(nameKey, missing, Integer::sum);
            }
        }

        return toDeckDto(deck, ownedMaps);
    }

    @Transactional(readOnly = true)
    public List<DeckDto> listDecks(String token) {
        AppUser user = authService.resolveUser(token);
        return listDecksForUser(user);
    }

    @Transactional(readOnly = true)
    public List<DeckDto> listDecksForUser(AppUser user) {
        OwnedMaps ownedMaps = computeOwnedMaps(user);
        return deckRepository.findByOwnerOrderByIdAsc(user).stream()
                .map(deck -> toDeckDto(deck, ownedMaps))
                .toList();
    }

    @Transactional
    public DeckDto createDeck(DeckCreateRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        String format = normalizeFormat(req.format());
        Deck deck = new Deck(user, req.name().trim(), format);
        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMaps(user));
    }

    @Transactional
    public DeckDto updateDeck(Long deckId, DeckUpdateRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));

        String format = normalizeFormat(req.format());
        deck.setName(req.name().trim());
        deck.setFormat(format);
        if (req.coverImageUrl() != null) {
            String trimmedCover = req.coverImageUrl().trim();
            if (trimmedCover.isEmpty()) {
                deck.setCoverImageUrl(null);
            } else if (trimmedCover.startsWith("https://") || trimmedCover.startsWith("http://")) {
                deck.setCoverImageUrl(trimmedCover.length() <= 500 ? trimmedCover : trimmedCover.substring(0, 500));
            } else {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "URL de portada inválida (usa https://)");
            }
        }
        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMaps(user));
    }

    @Transactional
    public void deleteDeck(Long deckId, String token) {
        AppUser user = authService.resolveUser(token);
        List<Deck> userDecks = deckRepository.findByOwnerOrderByIdAsc(user);
        if (userDecks.size() <= 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No puedes eliminar tu único mazo activo");
        }

        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));
        deckRepository.delete(deck);
    }

    @Transactional
    public DeckDto changeCardQty(Long deckId, DeckCardChangeRequest req, String token) {
        if (req == null || req.cardId() == null || req.delta() == null
                || req.delta() == 0 || req.delta() < -99 || req.delta() > 99) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parámetros de cambio inválidos");
        }

        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));
        Card card = cardRepository.findById(req.cardId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        DeckCard existing = deck.getCards().stream()
                .filter(dc -> dc.getCard().getId().equals(card.getId()))
                .findFirst()
                .orElse(null);

        int currentQty = existing != null ? existing.getQuantity() : 0;
        int newQty = currentQty + req.delta();
        int totalSameNameQty = countCopiesByCardName(deck, card.getName());
        int newTotalSameNameQty = totalSameNameQty + req.delta();
        int maxCopies = maxCopiesForFormat(deck.getFormat(), card);

        if (req.delta() > 0 && newTotalSameNameQty > maxCopies) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El formato " + deck.getFormat() + " permite un máximo de " + maxCopies + " copia(s) de " + card.getName());
        }

        if (newQty <= 0) {
            if (existing != null) {
                deck.getCards().remove(existing);
            }
        } else {
            if (existing != null) {
                existing.setQuantity(newQty);
            } else {
                String category = categorizeCardSmart(card);
                deck.addCard(new DeckCard(deck, card, category, newQty));
            }
        }

        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMaps(user));
    }

    @Transactional
    public DeckDto updateCardCategory(Long deckId, Long deckCardId, DeckCardCategoryRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));
        DeckCard target = deck.getCards().stream()
                .filter(dc -> dc.getId().equals(deckCardId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada en el mazo"));

        String normalized = normalizeCategoryName(req.category());
        target.setCategory(normalized);
        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMaps(user));
    }

    @Transactional
    public DeckDto swapCardPrint(Long deckId, Long deckCardId, CardDto chosenPrint, String token) {
        if (chosenPrint == null || chosenPrint.name() == null || chosenPrint.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Edición de carta inválida");
        }
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));
        DeckCard target = deck.getCards().stream()
                .filter(dc -> dc.getId().equals(deckCardId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada en el mazo"));

        if (target.getCard() == null || target.getCard().getName() == null
                || !target.getCard().getName().trim().equalsIgnoreCase(chosenPrint.name().trim())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La edición seleccionada no corresponde a la carta del mazo");
        }

        CardDto importedDto = scryfallService.importCard(chosenPrint);
        Card newCard = cardRepository.findById(importedDto.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No se pudo importar la edición"));

        if (!target.getCard().getId().equals(newCard.getId())) {
            DeckCard duplicate = deck.getCards().stream()
                    .filter(dc -> !dc.getId().equals(target.getId()) && dc.getCard().getId().equals(newCard.getId()))
                    .findFirst()
                    .orElse(null);
            if (duplicate != null) {
                int maxCopies = maxCopiesForFormat(deck.getFormat(), newCard);
                duplicate.setQuantity(Math.min(maxCopies, duplicate.getQuantity() + target.getQuantity()));
                deck.getCards().remove(target);
            } else {
                target.setCard(newCard);
            }
        }

        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMaps(user));
    }

    @Transactional
    public DeckImportResultDto importDeckList(Long deckId, DeckImportRequest req, String token) {
        if (req == null || req.deckList() == null || req.deckList().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La lista de cartas no puede estar vacía");
        }

        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));

        int importedCount = 0;
        List<String> notFound = new ArrayList<>();

        String[] lines = req.deckList().split("\\r?\\n");
        for (String rawLine : lines) {
            String trimmed = rawLine.trim();
            if (trimmed.isEmpty()
                    || trimmed.startsWith("//")
                    || trimmed.startsWith("#")
                    || SECTION_HEADERS.contains(trimmed.toLowerCase(Locale.ROOT))) {
                continue;
            }

            Matcher matcher = DECK_LINE_PATTERN.matcher(trimmed);
            if (!matcher.matches()) {
                continue;
            }

            int qty;
            try {
                qty = Integer.parseInt(matcher.group(1));
            } catch (NumberFormatException ex) {
                continue;
            }
            if (qty <= 0) {
                continue;
            }

            String rawRest = matcher.group(2);
            String importedCategory = extractArchidektCategory(rawRest);
            String remainder = stripDeckLineDecorations(rawRest);
            if (remainder.isBlank()) {
                continue;
            }

            String cardName = remainder;
            String optSet = null;

            Matcher setMatcher = SET_AND_COLLECTOR_PATTERN.matcher(remainder);
            if (setMatcher.matches()) {
                cardName = setMatcher.group(1).trim();
                optSet = setMatcher.group(2).trim().toUpperCase(Locale.ROOT);
            } else {
                Matcher bracketSet = Pattern.compile("^(.*?)\\s+\\[([A-Za-z0-9]{2,6})\\]\\s*$").matcher(remainder);
                if (bracketSet.matches()) {
                    cardName = bracketSet.group(1).trim();
                    optSet = bracketSet.group(2).trim().toUpperCase(Locale.ROOT);
                }
            }

            if (cardName.isBlank()) {
                continue;
            }

            Optional<Card> cardOpt = resolveOrImportCard(cardName, optSet);
            if (cardOpt.isEmpty()) {
                notFound.add(cardName);
                continue;
            }

            Card card = cardOpt.get();
            DeckCard existing = deck.getCards().stream()
                    .filter(dc -> dc.getCard().getId().equals(card.getId()))
                    .findFirst()
                    .orElse(null);

            int maxCopies = maxCopiesForFormat(deck.getFormat(), card);
            int currentQty = existing != null ? existing.getQuantity() : 0;
            int totalSameNameQty = countCopiesByCardName(deck, card.getName());
            int remainingAllowed = Math.max(0, maxCopies - totalSameNameQty);
            int added = Math.min(qty, remainingAllowed);
            int targetQty = currentQty + added;

            if (existing != null) {
                existing.setQuantity(targetQty);
                if (importedCategory != null) {
                    existing.setCategory(importedCategory);
                }
            } else if (targetQty > 0) {
                String cat = importedCategory != null ? importedCategory : categorizeCardSmart(card);
                deck.addCard(new DeckCard(deck, card, cat, targetQty));
            }
            importedCount += added;
        }

        Deck saved = deckRepository.save(deck);
        return new DeckImportResultDto(toDeckDto(saved, computeOwnedMaps(user)), importedCount, notFound);
    }

    private String stripDeckLineDecorations(String raw) {
        if (raw == null) {
            return "";
        }
        String cleaned = raw.trim();
        // Remove Archidekt category tags like [Counters], [Land], [Tax], [Commander{top}], [Sac Outlet]
        // Only strip bracket blocks that are NOT a bare 2-5 char set code right at the end when no (set) exists
        if (cleaned.contains("(")) {
            cleaned = cleaned.replaceAll("\\s*\\[[^\\]]*\\]", "");
        } else {
            // Strip multi-word, braced, or title-case Archidekt tags like [Commander{top}], [Sac Outlet], [Tax]
            // while preserving classic [SET] codes of 2-5 uppercase/alphanumeric chars if alone
            cleaned = cleaned.replaceAll("\\s*\\[(?:[^\\]]*\\{[^\\]]*\\}|[^\\]]*\\s+[^\\]]*|[A-Z][a-z]{2,})\\]", "");
        }
        // Remove Moxfield tags (#tag) and category markers (^Category^)
        cleaned = cleaned.replaceAll("\\s+#\\S+", "");
        cleaned = cleaned.replaceAll("\\s*\\^[^^]*\\^", "");
        // Remove foil/etched markers (*F*, *E*, *f*, *e*)
        cleaned = cleaned.replaceAll("\\s*\\*[A-Za-z]+\\*", "");
        return cleaned.trim();
    }

    private Optional<Card> findLocalCardByName(String cardName, String optSet) {
        if (optSet != null && !optSet.isBlank()) {
            Optional<Card> bySet = cardRepository.findFirstByNameIgnoreCaseAndSetCodeIgnoreCase(cardName, optSet);
            if (bySet.isPresent()) {
                return bySet;
            }
        }
        return cardRepository.findFirstByNameIgnoreCase(cardName);
    }

    private Optional<Card> resolveOrImportCard(String cardName, String optSet) {
        Optional<Card> local = findLocalCardByName(cardName, optSet);
        if (local.isPresent()) {
            return local;
        }
        if (cardName.contains("//")) {
            String frontFace = cardName.split("//", 2)[0].trim();
            if (!frontFace.isEmpty()) {
                Optional<Card> byFront = findLocalCardByName(frontFace, optSet)
                        .or(() -> cardRepository.findFirstByNameStartingWithIgnoreCase(frontFace + " //"));
                if (byFront.isPresent()) {
                    return byFront;
                }
            }
        }

        try {
            String sanitizedName = cardName.replace("\"", "");
            String exactQuery = "!\"" + sanitizedName + "\"" + (optSet != null ? " e:" + optSet : "");
            List<CardDto> matches = scryfallService.searchLive(exactQuery);
            if (matches.isEmpty() && optSet != null) {
                matches = scryfallService.searchLive("!\"" + sanitizedName + "\"");
            }
            if (matches.isEmpty()) {
                matches = scryfallService.searchLive(sanitizedName);
            }
            if (!matches.isEmpty()) {
                CardDto imported = scryfallService.importCard(matches.get(0));
                if (imported != null && imported.id() != null) {
                    return cardRepository.findById(imported.id());
                }
            }
        } catch (ResponseStatusException ignored) {
            // Scryfall unavailable or rejected: treat card as not found
        }
        return Optional.empty();
    }

    private String normalizeFormat(String rawFormat) {
        if (rawFormat == null || rawFormat.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Formato inválido. Formatos permitidos: Commander, Modern, Standard, Pioneer, Legacy, Pauper");
        }
        String canonical = VALID_FORMATS.get(rawFormat.trim().toLowerCase(Locale.ROOT));
        if (canonical == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Formato inválido: " + rawFormat.trim()
                            + ". Formatos permitidos: Commander, Modern, Standard, Pioneer, Legacy, Pauper");
        }
        return canonical;
    }

    private int maxCopiesForFormat(String format, Card card) {
        if (isBasicLand(card)) {
            return 99;
        }
        if ("Commander".equalsIgnoreCase(format)) {
            return 1;
        }
        return 4;
    }

    private boolean isBasicLand(Card card) {
        if (card.getTypeLine() == null) {
            return false;
        }
        String lower = card.getTypeLine().toLowerCase(Locale.ROOT);
        return lower.contains("basic") && lower.contains("land");
    }

    private String extractArchidektCategory(String rawRest) {
        if (rawRest == null || !rawRest.contains("[")) {
            return null;
        }
        Matcher m = ARCHIDEKT_CAT_PATTERN.matcher(rawRest);
        while (m.find()) {
            String content = m.group(1).trim();
            if (content.isEmpty()) {
                continue;
            }
            // Skip if it looks like a bare uppercase set code when no (set) is present
            if (!rawRest.contains("(") && content.matches("^[A-Z0-9]{2,5}$")) {
                continue;
            }
            // Strip Archidekt modifier suffixes like {top}, {noDeck}
            String clean = content.replaceAll("\\{[^}]*\\}", "").trim();
            if (!clean.isEmpty()) {
                return normalizeCategoryName(clean);
            }
        }
        return null;
    }

    private String normalizeCategoryName(String raw) {
        if (raw == null || raw.isBlank()) {
            return CAT_ARTIFACTS_ENCHANTMENTS;
        }
        String trimmed = raw.trim();
        if (trimmed.length() > 40) {
            trimmed = trimmed.substring(0, 40).trim();
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return switch (lower) {
            case "commander", "comandante" -> "Commander";
            case "land", "lands", "tierra", "tierras" -> CAT_LANDS;
            case "creature", "creatures", "criatura", "criaturas" -> CAT_CREATURES;
            default -> trimmed;
        };
    }

    private String categorizeCardSmart(Card card) {
        String typeLine = card.getTypeLine() != null ? card.getTypeLine().toLowerCase(Locale.ROOT) : "";
        String oracle = card.getOracleText() != null ? card.getOracleText().toLowerCase(Locale.ROOT) : "";
        if (typeLine.contains("land")) {
            return CAT_LANDS;
        }
        if (oracle.contains("search your library for a basic land")
                || oracle.contains("search your library for up to two basic land")
                || oracle.contains("search your library for a land")
                || oracle.contains("add {")
                || oracle.contains("add one mana")
                || oracle.contains("add two mana")
                || oracle.contains("add three mana")) {
            return "Ramp";
        }
        if (oracle.contains("destroy target")
                || oracle.contains("exile target")
                || oracle.contains("counter target")
                || oracle.contains("each opponent sacrifices")
                || oracle.contains("destroy all")) {
            return "Removal";
        }
        if (oracle.contains("draw a card")
                || oracle.contains("draw two cards")
                || oracle.contains("draw three cards")
                || oracle.contains("draw x cards")) {
            return "Draw";
        }
        if (oracle.contains("creature token")
                || oracle.contains("treasure token")
                || oracle.contains("food token")
                || oracle.contains("create a ")) {
            return "Tokens";
        }
        if (oracle.contains("+1/+1 counter") || oracle.contains("proliferate")) {
            return "Counters";
        }
        if (oracle.contains("hexproof") || oracle.contains("indestructible") || oracle.contains("protection from")) {
            return "Protection";
        }
        return categorizeCard(card.getTypeLine());
    }

    private String categorizeCard(String typeLine) {
        if (typeLine == null) {
            return CAT_ARTIFACTS_ENCHANTMENTS;
        }
        String lower = typeLine.toLowerCase(Locale.ROOT);
        if (lower.contains("land")) {
            return CAT_LANDS;
        }
        if (lower.contains("creature")) {
            return CAT_CREATURES;
        }
        if (lower.contains("instant") || lower.contains("sorcery") || lower.contains("planeswalker")) {
            return CAT_SPELLS;
        }
        return CAT_ARTIFACTS_ENCHANTMENTS;
    }

    private int countCopiesByCardName(Deck deck, String cardName) {
        if (deck == null || deck.getCards() == null || cardName == null || cardName.isBlank()) {
            return 0;
        }
        String normalized = cardName.trim();
        int total = 0;
        for (DeckCard dc : deck.getCards()) {
            if (dc.getCard() != null && dc.getCard().getName() != null
                    && dc.getCard().getName().trim().equalsIgnoreCase(normalized)) {
                total += dc.getQuantity() != null ? dc.getQuantity() : 0;
            }
        }
        return total;
    }

    private record OwnedMaps(Map<Long, Integer> byCardId, Map<String, Integer> byCardName) {
    }

    private OwnedMaps computeOwnedMaps(AppUser user) {
        Map<Long, Integer> byId = new HashMap<>();
        Map<String, Integer> byName = new HashMap<>();
        for (InventoryItem item : inventoryItemRepository.findByOwnerOrderByIdAsc(user)) {
            if (item.getCard() == null) {
                continue;
            }
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            if (qty <= 0) {
                continue;
            }
            byId.merge(item.getCard().getId(), qty, Integer::sum);
            if (item.getCard().getName() != null) {
                byName.merge(item.getCard().getName().trim().toLowerCase(Locale.ROOT), qty, Integer::sum);
            }
        }
        return new OwnedMaps(byId, byName);
    }

    private int resolveOwnedQty(OwnedMaps ownedMaps, Card card) {
        if (ownedMaps == null || card == null) {
            return 0;
        }
        int byId = ownedMaps.byCardId().getOrDefault(card.getId(), 0);
        int byName = card.getName() != null
                ? ownedMaps.byCardName().getOrDefault(card.getName().trim().toLowerCase(Locale.ROOT), 0)
                : 0;
        return Math.max(byId, byName);
    }

    private DeckDto toDeckDto(Deck deck, OwnedMaps ownedMaps) {
        Map<String, List<DeckCardDto>> grouped = new LinkedHashMap<>();

        List<DeckCard> sortedCards = deck.getCards().stream()
                .sorted(Comparator.comparing((DeckCard dc) -> dc.getCard().getCmc() != null ? dc.getCard().getCmc() : 0.0)
                        .thenComparing(dc -> dc.getCard().getName(), String.CASE_INSENSITIVE_ORDER))
                .toList();

        for (DeckCard dc : sortedCards) {
            Card c = dc.getCard();
            String cat = (dc.getCategory() != null && !dc.getCategory().isBlank())
                    ? dc.getCategory().trim()
                    : categorizeCardSmart(c);

            DeckCardDto dto = new DeckCardDto(
                    dc.getId(),
                    c.getId(),
                    c.getName(),
                    c.getSetCode(),
                    c.getCmc() != null ? c.getCmc() : 0.0,
                    CardMapper.splitCsv(c.getManaCost()),
                    c.getTypeLine(),
                    c.getPriceEur() != null ? c.getPriceEur() : BigDecimal.ZERO,
                    c.getOracleText() != null ? c.getOracleText() : "",
                    c.getImageNormalUrl(),
                    c.getImageSmallUrl(),
                    dc.getQuantity(),
                    resolveOwnedQty(ownedMaps, c),
                    CardMapper.splitCsv(c.getFormats()),
                    cat
            );
            grouped.computeIfAbsent(cat, ignored -> new ArrayList<>()).add(dto);
        }

        List<DeckGroupDto> groups = grouped.entrySet().stream()
                .filter(e -> !e.getValue().isEmpty())
                .sorted((a, b) -> Integer.compare(categoryOrderWeight(a.getKey()), categoryOrderWeight(b.getKey())) != 0
                        ? Integer.compare(categoryOrderWeight(a.getKey()), categoryOrderWeight(b.getKey()))
                        : a.getKey().compareToIgnoreCase(b.getKey()))
                .map(e -> new DeckGroupDto(e.getKey(), e.getValue()))
                .toList();

        return new DeckDto(deck.getId(), deck.getName(), deck.getFormat(), deck.getCoverImageUrl(), groups);
    }

    private int categoryOrderWeight(String cat) {
        if (cat == null) return 50;
        if ("Commander".equalsIgnoreCase(cat)) return 0;
        if (CAT_LANDS.equalsIgnoreCase(cat)) return 90;
        return 10;
    }
}
