package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDetailDto;
import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.CardDtos.SellerOfferDto;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.WishlistItemRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CardService {

    private final CardRepository cardRepository;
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
        List<Card> cards = cardRepository.findAll();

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
    public CardDetailDto getCardDetail(Long cardId, String token) {
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        AppUser user = authService.resolveUser(token);
        boolean inWishlist = wishlistItemRepository.existsByOwnerAndCard(user, card);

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
