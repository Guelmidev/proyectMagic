package com.canjemtg.dto;

import java.math.BigDecimal;
import java.util.List;

public final class InventoryDtos {

    private InventoryDtos() {
    }

    public record AddInventoryRequest(
            Long cardId,
            Integer quantity,
            String conditionGrade) {
    }

    public record UpdateInventoryQtyRequest(
            Integer quantity) {
    }

    public record InventoryItemDto(
            Long id,
            Long cardId,
            String name,
            String setCode,
            String rarity,
            String conditionGrade,
            BigDecimal unitPrice,
            Integer quantity,
            String imageNormalUrl,
            String imageSmallUrl) {
    }

    public record PortfolioKpisDto(
            BigDecimal totalValue,
            Integer totalCards,
            Integer uniqueCards,
            String topCardName,
            BigDecimal topCardValue,
            Integer wishlistCount) {
    }

    public record PortfolioPointDto(
            String label,
            BigDecimal totalValue) {
    }

    public record InventoryResponse(
            List<InventoryItemDto> items,
            PortfolioKpisDto kpis,
            List<PortfolioPointDto> history) {
    }

    public record WishlistToggleResponse(
            boolean inWishlist,
            Integer wishlistCount) {
    }
}
