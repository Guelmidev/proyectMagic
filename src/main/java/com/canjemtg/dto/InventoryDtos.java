package com.canjemtg.dto;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.util.List;

public final class InventoryDtos {

    private InventoryDtos() {
    }

    public record AddInventoryRequest(
            Long cardId,
            Integer quantity,
            String conditionGrade,
            BigDecimal unitPrice) {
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
            BigDecimal marketPrice,
            BigDecimal profitLoss,
            Double profitLossPct,
            Integer quantity,
            List<String> colors,
            String imageNormalUrl,
            String imageSmallUrl) {
    }

    public record PortfolioKpisDto(
            BigDecimal totalValue,
            BigDecimal totalCost,
            BigDecimal totalProfitLoss,
            Double totalProfitLossPct,
            Integer totalCards,
            Integer uniqueCards,
            String topCardName,
            BigDecimal topCardValue,
            Integer wishlistCount) {
    }

    public record AnalyticsBucketDto(
            String label,
            Integer count,
            BigDecimal totalValue,
            Double percentage) {
    }

    public record PortfolioAnalyticsDto(
            List<AnalyticsBucketDto> byColor,
            List<AnalyticsBucketDto> byRarity,
            List<AnalyticsBucketDto> bySet) {
    }

    public record CsvImportRequest(
            @NotBlank String csv) {
    }

    public record CsvImportResultDto(
            InventoryResponse inventory,
            int importedRows,
            int skippedRows,
            List<String> notFound) {
    }

    public record PortfolioPointDto(
            String label,
            BigDecimal totalValue) {
    }

    public record InventoryResponse(
            List<InventoryItemDto> items,
            PortfolioKpisDto kpis,
            PortfolioAnalyticsDto analytics,
            List<PortfolioPointDto> history) {
    }

    public record WishlistToggleResponse(
            boolean inWishlist,
            Integer wishlistCount) {
    }
}
