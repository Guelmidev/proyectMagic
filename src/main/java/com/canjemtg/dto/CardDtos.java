package com.canjemtg.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class CardDtos {

    private CardDtos() {
    }

    public record CardDto(
            Long id,
            String scryfallId,
            String slug,
            String name,
            String setCode,
            String rarity,
            Double cmc,
            List<String> mana,
            String typeLine,
            List<String> formats,
            String oracleText,
            String imageNormalUrl,
            String imageSmallUrl,
            BigDecimal priceEur,
            Double trend7d,
            Boolean foil,
            String conditionGrade,
            String seller,
            List<String> tags) {
    }

    public record SellerOfferDto(
            String seller,
            String conditionGrade,
            BigDecimal priceEur) {
    }

    public record CardDetailDto(
            CardDto card,
            boolean inWishlist,
            List<SellerOfferDto> offers) {
    }

    public record SyncStatusDto(
            String bulkType,
            String status,
            String scryfallUpdatedAt,
            LocalDateTime lastSyncedAt,
            Integer processedCards,
            Integer totalCardsInDb,
            String lastError) {
    }
}
