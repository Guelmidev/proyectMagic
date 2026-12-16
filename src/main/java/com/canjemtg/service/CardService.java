package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDetailDto;
import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.CardDtos.SellerOfferDto;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.DeckCard;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.WishlistItem;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.WishlistItemRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CardService {

    private final CardRepository cardRepository;
    private final DeckRepository deckRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final WishlistItemRepository wishlistItemRepository;
    private final AuthService authService;
    private final CardMapper cardMapper;
    private final ScryfallService scryfallService;

    @Transactional(readOnly = true)
    public List<CardDto> listCards(String query, String tag, String sort, String dir) {
        return listCards(query, tag, sort, dir, 60, false);
    }

    @Transactional(readOnly = true)
    public List<CardDto> listCards(
            String query,
            String tag,
            String sort,
            String dir,
            int limit,
            boolean fallbackScryfall) {
        int clampedLimit = Math.max(1, Math.min(120, limit));
        boolean hasQuery = query != null && !query.isBlank();
        boolean hasTag = tag != null && !tag.isBlank() && !"all".equalsIgnoreCase(tag.trim());

        List<Card> cards;
        if (!hasQuery && !hasTag) {
            Sort.Direction direction = "asc".equalsIgnoreCase(dir) ? Sort.Direction.ASC : Sort.Direction.DESC;
            String sortProp = mapSortProperty(sort);
            if (sortProp != null) {
                cards = cardRepository.findAll(PageRequest.of(0, clampedLimit, Sort.by(direction, sortProp))).getContent();
                return cards.stream().map(cardMapper::toDto).toList();
            }
            cards = cardRepository.findPopularCards(Math.max(clampedLimit * 2, 120));
        } else if (!hasQuery) {
            cards = cardRepository.findByTagLike("%" + tag.trim().toLowerCase(Locale.ROOT) + "%", Math.max(clampedLimit * 2, 160));
        } else if (!hasTag && isSimpleSingleWordQuery(query)) {
            cards = cardRepository.searchSimpleText("%" + query.trim().toLowerCase(Locale.ROOT) + "%", 300);
        } else {
            cards = cardRepository.findAll();
        }

        Comparator<Card> comparator = buildComparator(sort);
        if ("desc".equalsIgnoreCase(dir)) {
            comparator = comparator.reversed();
        }

        List<CardDto> results = cards.stream()
                .filter(card -> matchesTag(card, tag))
                .filter(card -> matchesQuery(card, query))
                .sorted(comparator)
                .limit(clampedLimit)
                .map(cardMapper::toDto)
                .toList();

        if (results.isEmpty() && fallbackScryfall && query != null && query.trim().length() >= 3) {
            return scryfallService.searchLive(query.trim()).stream()
                    .limit(clampedLimit)
                    .toList();
        }

        return results;
    }

    @Transactional(readOnly = true)
    public List<CardDto> getRandomCards(int limit) {
        int clamped = Math.max(1, Math.min(40, limit));
        List<Card> cards = cardRepository.findRandomPlayableCards(clamped);
        if (cards.size() < clamped) {
            cards = cardRepository.findRandomCards(clamped);
        }
        return cards.stream()
                .map(cardMapper::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CardDto> getFeedCards(String mode, int limit, int offset, boolean shuffle, String token) {
        int clamped = Math.max(1, Math.min(60, limit));
        int safeOffset = Math.max(0, Math.min(600, offset));
        int targetEnd = safeOffset + clamped;
        String normalizedMode = mode == null ? "for_you" : mode.trim().toLowerCase(Locale.ROOT);

        List<Card> selected = switch (normalizedMode) {
            case "random" -> {
                List<Card> rnd = cardRepository.findRandomPlayableCards(clamped);
                yield rnd.size() < clamped ? cardRepository.findRandomCards(clamped) : rnd;
            }
            case "popular" -> {
                List<Card> pool = new ArrayList<>(cardRepository.findPopularCards(Math.max(targetEnd, 96)));
                if (shuffle && safeOffset == 0 && pool.size() > clamped) {
                    Collections.shuffle(pool);
                    yield pool.subList(0, Math.min(clamped, pool.size()));
                }
                yield safeOffset >= pool.size()
                        ? List.of()
                        : pool.subList(safeOffset, Math.min(targetEnd, pool.size()));
            }
            case "movers" -> {
                List<Card> pool = new ArrayList<>(cardRepository.findTopMovers(Math.max(targetEnd, 96)));
                if (shuffle && safeOffset == 0 && pool.size() > clamped) {
                    Collections.shuffle(pool);
                    yield pool.subList(0, Math.min(clamped, pool.size()));
                }
                yield safeOffset >= pool.size()
                        ? List.of()
                        : pool.subList(safeOffset, Math.min(targetEnd, pool.size()));
            }
            case "bargains" -> {
                List<Card> pool = new ArrayList<>(cardRepository.findBargainCards(Math.max(targetEnd, 96)));
                if (shuffle && safeOffset == 0 && pool.size() > clamped) {
                    Collections.shuffle(pool);
                    yield pool.subList(0, Math.min(clamped, pool.size()));
                }
                yield safeOffset >= pool.size()
                        ? List.of()
                        : pool.subList(safeOffset, Math.min(targetEnd, pool.size()));
            }
            default -> buildForYouFeed(clamped, safeOffset, shuffle, token);
        };

        return selected.stream()
                .map(cardMapper::toDto)
                .toList();
    }

    private List<Card> buildForYouFeed(int limit, int offset, boolean shuffle, String token) {
        Set<Long> ownedIds = new HashSet<>();
        Map<String, Integer> colorAffinity = new HashMap<>();
        Set<String> preferredFormats = new HashSet<>();
        Long userId = null;

        try {
            AppUser user = authService.resolveOptionalUser(token).orElse(null);
            if (user != null) {
                userId = user.getId();
                for (InventoryItem item : inventoryItemRepository.findByOwnerOrderByIdAsc(user)) {
                    if (item.getCard() != null && item.getCard().getId() != null) {
                        ownedIds.add(item.getCard().getId());
                    }
                }
                for (Deck deck : deckRepository.findByOwnerOrderByIdAsc(user)) {
                    if (deck.getFormat() != null && !deck.getFormat().isBlank()) {
                        preferredFormats.add(deck.getFormat().trim().toLowerCase(Locale.ROOT));
                    }
                    if (deck.getCards() != null) {
                        for (DeckCard dc : deck.getCards()) {
                            if (dc.getCard() != null) {
                                addManaColors(dc.getCard().getManaCost(), colorAffinity, dc.getQuantity() != null ? dc.getQuantity() : 1);
                            }
                        }
                    }
                }
                for (WishlistItem wi : wishlistItemRepository.findByOwner(user)) {
                    if (wi.getCard() != null) {
                        addManaColors(wi.getCard().getManaCost(), colorAffinity, 4);
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall back to community interest feed for unauthenticated/guest contexts
        }

        int totalColorWeight = colorAffinity.values().stream().mapToInt(Integer::intValue).sum();
        int poolTarget = shuffle ? Math.max(offset + limit + 120, 320) : Math.max(660, offset + limit);

        Map<Long, Card> candidateMap = new LinkedHashMap<>();
        for (Card c : cardRepository.findPopularCards(poolTarget)) {
            candidateMap.put(c.getId(), c);
        }
        for (Card c : cardRepository.findTopMovers(shuffle ? Math.max(80, limit * 2) : 120)) {
            candidateMap.putIfAbsent(c.getId(), c);
        }
        if (shuffle) {
            for (Card c : cardRepository.findRandomPlayableCards(60)) {
                candidateMap.putIfAbsent(c.getId(), c);
            }
        }

        LocalDate today = LocalDate.now();
        long seedUserId = userId != null ? userId : 0L;
        record ScoredCard(Card card, double score) {}

        List<ScoredCard> scored = new ArrayList<>(candidateMap.size());
        for (Card card : candidateMap.values()) {
            double score = 0.0;

            Integer rank = card.getEdhrecRank();
            if (rank != null && rank > 0) {
                score += Math.max(0.0, 45.0 - Math.log10(rank + 1.0) * 10.5);
            } else {
                score += 12.0;
            }

            double trend = card.getTrend7d() != null ? card.getTrend7d() : 0.0;
            score += Math.max(-4.0, Math.min(16.0, trend * 1.4));

            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
            if (price.compareTo(new BigDecimal("1.00")) >= 0 && price.compareTo(new BigDecimal("80.00")) <= 0) {
                score += 8.0;
            }

            if (!ownedIds.contains(card.getId())) {
                score += 18.0;
            }

            if (totalColorWeight > 0) {
                Set<String> cardColors = extractBasicColors(card.getManaCost());
                if (!cardColors.isEmpty()) {
                    double colorMatch = 0.0;
                    for (String col : cardColors) {
                        colorMatch += colorAffinity.getOrDefault(col, 0) / (double) totalColorWeight;
                    }
                    score += Math.min(20.0, colorMatch * 26.0);
                }
            }

            if (!preferredFormats.isEmpty() && card.getFormats() != null) {
                String lowerFormats = card.getFormats().toLowerCase(Locale.ROOT);
                for (String fmt : preferredFormats) {
                    if (lowerFormats.contains(fmt)) {
                        score += 8.0;
                        break;
                    }
                }
            }

            if (shuffle) {
                score += ThreadLocalRandom.current().nextDouble(0.0, 28.0);
            } else {
                int seed = Objects.hash(seedUserId, today, card.getId());
                score += (Math.floorMod(seed, 1000) / 1000.0) * 6.0;
            }
            scored.add(new ScoredCard(card, score));
        }

        scored.sort(Comparator.comparingDouble(ScoredCard::score).reversed()
                .thenComparing(sc -> sc.card().getId()));
        return scored.stream()
                .skip(offset)
                .limit(limit)
                .map(ScoredCard::card)
                .toList();
    }

    private void addManaColors(String manaCost, Map<String, Integer> colorCounts, int weight) {
        for (String col : extractBasicColors(manaCost)) {
            colorCounts.merge(col, Math.max(1, weight), Integer::sum);
        }
    }

    private Set<String> extractBasicColors(String manaCost) {
        Set<String> colors = new HashSet<>();
        if (manaCost == null || manaCost.isBlank()) {
            return colors;
        }
        String upper = manaCost.toUpperCase(Locale.ROOT);
        for (String col : List.of("W", "U", "B", "R", "G")) {
            if (upper.contains(col)) {
                colors.add(col);
            }
        }
        return colors;
    }

    private boolean isSimpleSingleWordQuery(String query) {
        String trimmed = query.trim();
        return !trimmed.isEmpty()
                && !trimmed.contains(" ")
                && !trimmed.contains(":")
                && !trimmed.contains("<")
                && !trimmed.contains(">")
                && !trimmed.contains("=");
    }

    private String mapSortProperty(String sort) {
        if (sort == null || sort.isBlank()) {
            return "id";
        }
        return switch (sort.trim().toLowerCase(Locale.ROOT)) {
            case "name" -> "name";
            case "set" -> "setCode";
            case "trend" -> "trend7d";
            case "price" -> "priceEur";
            default -> null;
        };
    }

    @Transactional(readOnly = true)
    public CardDetailDto getCardDetail(Long cardId, String token) {
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        boolean inWishlist = authService.resolveOptionalUser(token)
                .map(user -> wishlistItemRepository.existsByOwnerAndCard(user, card))
                .orElse(false);

        BigDecimal basePrice = card.getPriceEur() != null ? card.getPriceEur() : new BigDecimal("1.00");
        BigDecimal deckLabPrice = basePrice.multiply(new BigDecimal("1.04")).setScale(2, RoundingMode.HALF_UP);
        BigDecimal nortePrice = basePrice.multiply(new BigDecimal("0.96")).setScale(2, RoundingMode.HALF_UP);
        if (nortePrice.compareTo(new BigDecimal("0.10")) < 0) {
            nortePrice = new BigDecimal("0.10");
        }

        String primarySeller = card.getSeller() != null && !card.getSeller().isBlank()
                ? card.getSeller()
                : "MadridSingles";
        String primaryCond = card.getConditionGrade() != null && !card.getConditionGrade().isBlank()
                ? card.getConditionGrade()
                : "NM";

        List<SellerOfferDto> offers = List.of(
                new SellerOfferDto(primarySeller, primaryCond, basePrice.setScale(2, RoundingMode.HALF_UP)),
                new SellerOfferDto("DeckLabES", "NM", deckLabPrice),
                new SellerOfferDto("NorteCards", "EX", nortePrice)
        ).stream()
                .sorted(Comparator.comparing(SellerOfferDto::priceEur))
                .toList();

        return new CardDetailDto(cardMapper.toDto(card), inWishlist, offers);
    }

    private boolean matchesTag(Card card, String tag) {
        if (tag == null || tag.isBlank() || "all".equalsIgnoreCase(tag.trim())) {
            return true;
        }
        String target = tag.trim().toLowerCase(Locale.ROOT);
        return CardMapper.splitCsv(card.getTags()).stream()
                .anyMatch(t -> t.equalsIgnoreCase(target));
    }

    private boolean matchesQuery(Card card, String query) {
        if (query == null || query.isBlank()) {
            return true;
        }
        String[] tokens = query.trim().split("\\s+");
        for (String rawToken : tokens) {
            String token = rawToken.toLowerCase(Locale.ROOT);
            if (token.isEmpty()) {
                continue;
            }
            if (!matchesToken(card, token)) {
                return false;
            }
        }
        return true;
    }

    private boolean matchesToken(Card card, String token) {
        if (token.startsWith("t:")) {
            String val = token.substring(2);
            return containsIgnoreCase(card.getTypeLine(), val);
        }
        if (token.startsWith("e:")) {
            String val = token.substring(2);
            return containsIgnoreCase(card.getSetCode(), val);
        }
        if (token.startsWith("f:")) {
            String val = token.substring(2);
            return CardMapper.splitCsv(card.getFormats()).stream()
                    .anyMatch(f -> f.toLowerCase(Locale.ROOT).contains(val));
        }
        if (token.startsWith("c:")) {
            String colors = token.substring(2);
            if (colors.isEmpty()) {
                return true;
            }
            String combinedMana = String.join("", CardMapper.splitCsv(card.getManaCost()))
                    .toLowerCase(Locale.ROOT);
            for (int i = 0; i < colors.length(); i++) {
                if (combinedMana.indexOf(colors.charAt(i)) < 0) {
                    return false;
                }
            }
            return true;
        }
        if (token.equals("is:foil")) {
            return Boolean.TRUE.equals(card.getFoil());
        }
        if (token.startsWith("cmc<=")) {
            Double target = parseDoubleOrNull(token.substring(5));
            return target != null && getCmc(card) <= target;
        }
        if (token.startsWith("cmc>=")) {
            Double target = parseDoubleOrNull(token.substring(5));
            return target != null && getCmc(card) >= target;
        }
        if (token.startsWith("cmc=")) {
            Double target = parseDoubleOrNull(token.substring(4));
            return target != null && Double.compare(getCmc(card), target) == 0;
        }
        if (token.startsWith("cmc<")) {
            Double target = parseDoubleOrNull(token.substring(4));
            return target != null && getCmc(card) < target;
        }
        if (token.startsWith("cmc>")) {
            Double target = parseDoubleOrNull(token.substring(4));
            return target != null && getCmc(card) > target;
        }

        return containsIgnoreCase(card.getName(), token)
                || containsIgnoreCase(card.getSetCode(), token)
                || containsIgnoreCase(card.getTypeLine(), token);
    }

    private Comparator<Card> buildComparator(String sort) {
        if (sort == null || sort.isBlank()) {
            return Comparator.comparing(Card::getId);
        }
        return switch (sort.trim().toLowerCase(Locale.ROOT)) {
            case "name" -> Comparator.comparing(Card::getName, String.CASE_INSENSITIVE_ORDER);
            case "set" -> Comparator.comparing(Card::getSetCode, String.CASE_INSENSITIVE_ORDER)
                    .thenComparing(Card::getName, String.CASE_INSENSITIVE_ORDER);
            case "cond" -> Comparator.comparingInt(c -> conditionRank(c.getConditionGrade()));
            case "trend" -> Comparator.comparingDouble(c -> c.getTrend7d() != null ? c.getTrend7d() : 0.0);
            case "price" -> Comparator.comparing(c -> c.getPriceEur() != null ? c.getPriceEur() : BigDecimal.ZERO);
            default -> Comparator.comparing(Card::getId);
        };
    }

    private int conditionRank(String condition) {
        if (condition == null) {
            return 99;
        }
        return switch (condition.toUpperCase(Locale.ROOT)) {
            case "MT" -> 1;
            case "NM" -> 2;
            case "EX" -> 3;
            case "GD" -> 4;
            case "LP" -> 5;
            case "PL" -> 6;
            default -> 99;
        };
    }

    private double getCmc(Card card) {
        return card.getCmc() != null ? card.getCmc() : 0.0;
    }

    private boolean containsIgnoreCase(String field, String needle) {
        return field != null && field.toLowerCase(Locale.ROOT).contains(needle);
    }

    private Double parseDoubleOrNull(String value) {
        try {
            return Double.parseDouble(value);
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
