package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.entity.Card;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
public class CardMapper {

    public CardDto toDto(Card card) {
        return new CardDto(
                card.getId(),
                card.getScryfallId(),
                card.getSlug(),
                card.getName(),
                card.getSetCode(),
                card.getRarity(),
                card.getCmc() != null ? card.getCmc() : 0.0,
                splitCsv(card.getManaCost()),
                card.getTypeLine(),
                splitCsv(card.getFormats()),
                card.getOracleText() != null ? card.getOracleText() : "",
                card.getImageNormalUrl(),
                card.getImageSmallUrl(),
                card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO,
                card.getTrend7d() != null ? card.getTrend7d() : 0.0,
                Boolean.TRUE.equals(card.getFoil()),
                card.getConditionGrade() != null ? card.getConditionGrade() : "NM",
                card.getSeller() != null ? card.getSeller() : "MadridSingles",
                splitCsv(card.getTags())
        );
    }

    public static List<String> splitCsv(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    public static String joinCsv(List<String> values) {
        if (values == null || values.isEmpty()) {
            return "";
        }
        return values.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(String::trim)
                .collect(Collectors.joining(","));
    }
}
