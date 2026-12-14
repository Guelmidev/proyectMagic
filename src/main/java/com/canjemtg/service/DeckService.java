package com.canjemtg.service;

import com.canjemtg.dto.DeckDtos.DeckCardChangeRequest;
import com.canjemtg.dto.DeckDtos.DeckCardDto;
import com.canjemtg.dto.DeckDtos.DeckCreateRequest;
import com.canjemtg.dto.DeckDtos.DeckDto;
import com.canjemtg.dto.DeckDtos.DeckGroupDto;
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
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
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

    private final DeckRepository deckRepository;
    private final CardRepository cardRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final AuthService authService;

    public DeckService(
            DeckRepository deckRepository,
            CardRepository cardRepository,
            InventoryItemRepository inventoryItemRepository,
            AuthService authService) {
        this.deckRepository = deckRepository;
        this.cardRepository = cardRepository;
        this.inventoryItemRepository = inventoryItemRepository;
        this.authService = authService;
    }

    @Transactional(readOnly = true)
    public List<DeckDto> listDecks(String token) {
        AppUser user = authService.resolveUser(token);
        Map<Long, Integer> ownedByCardId = computeOwnedMap(user);
        return deckRepository.findByOwnerOrderByIdAsc(user).stream()
                .map(deck -> toDeckDto(deck, ownedByCardId))
                .toList();
    }

    @Transactional
    public DeckDto createDeck(DeckCreateRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = new Deck(user, req.name().trim(), req.format().trim());
        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMap(user));
    }

    @Transactional
    public DeckDto updateDeck(Long deckId, DeckUpdateRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));

        deck.setName(req.name().trim());
        deck.setFormat(req.format().trim());
        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMap(user));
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
        if (req == null || req.cardId() == null || req.delta() == null || req.delta() == 0) {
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
        int maxCopies = maxCopiesForFormat(deck.getFormat(), card);

        if (newQty > maxCopies) {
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
                String category = categorizeCard(card.getTypeLine());
                deck.addCard(new DeckCard(deck, card, category, newQty));
            }
        }

        Deck saved = deckRepository.save(deck);
        return toDeckDto(saved, computeOwnedMap(user));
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

    private Map<Long, Integer> computeOwnedMap(AppUser user) {
        Map<Long, Integer> map = new HashMap<>();
        for (InventoryItem item : inventoryItemRepository.findByOwnerOrderByIdAsc(user)) {
            Long cardId = item.getCard().getId();
            map.merge(cardId, item.getQuantity() != null ? item.getQuantity() : 0, Integer::sum);
        }
        return map;
    }

    private DeckDto toDeckDto(Deck deck, Map<Long, Integer> ownedByCardId) {
        Map<String, List<DeckCardDto>> grouped = new LinkedHashMap<>();
        for (String cat : STANDARD_CATEGORIES) {
            grouped.put(cat, new ArrayList<>());
        }

        List<DeckCard> sortedCards = deck.getCards().stream()
                .sorted(Comparator.comparing((DeckCard dc) -> dc.getCard().getCmc() != null ? dc.getCard().getCmc() : 0.0)
                        .thenComparing(dc -> dc.getCard().getName(), String.CASE_INSENSITIVE_ORDER))
                .toList();

        for (DeckCard dc : sortedCards) {
            Card c = dc.getCard();
            String cat = grouped.containsKey(dc.getCategory())
                    ? dc.getCategory()
                    : categorizeCard(c.getTypeLine());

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
                    ownedByCardId.getOrDefault(c.getId(), 0)
            );
            grouped.get(cat).add(dto);
        }

        List<DeckGroupDto> groups = grouped.entrySet().stream()
                .filter(e -> !e.getValue().isEmpty())
                .map(e -> new DeckGroupDto(e.getKey(), e.getValue()))
                .toList();

        return new DeckDto(deck.getId(), deck.getName(), deck.getFormat(), groups);
    }
}
