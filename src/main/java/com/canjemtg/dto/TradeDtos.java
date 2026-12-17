package com.canjemtg.dto;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class TradeDtos {

    private TradeDtos() {
    }

    public record TradeCardDto(
            Long cardId,
            String name,
            String setCode,
            String conditionGrade,
            BigDecimal priceEur,
            String imageSmallUrl,
            String imageNormalUrl,
            Integer availableQty) {
    }

    public record TradeLineItemDto(
            Long cardId,
            String name,
            String setCode,
            String conditionGrade,
            BigDecimal priceEur,
            Integer quantity,
            String imageSmallUrl,
            String imageNormalUrl) {
    }

    public record TradeProposalDto(
            Long id,
            String proposerHandle,
            String partnerHandle,
            String direction,
            String status,
            BigDecimal myTotal,
            BigDecimal theirTotal,
            LocalDateTime createdAt,
            LocalDateTime resolvedAt,
            String note,
            Integer myItemsCount,
            Integer theirItemsCount,
            List<String> myCardNames,
            List<String> theirCardNames,
            List<TradeLineItemDto> myCardItems,
            List<TradeLineItemDto> theirCardItems,
            boolean canAccept,
            boolean canReject) {
    }

    public record TradeWorkbenchResponse(
            String partnerHandle,
            List<String> availablePartners,
            List<TradeCardDto> myCards,
            List<TradeCardDto> theirCards,
            List<TradeProposalDto> proposals) {
    }

    public record TradeItemSelection(
            Long cardId,
            Integer quantity) {
    }

    public record CreateTradeRequest(
            String partnerHandle,
            List<Long> myCardIds,
            List<Long> theirCardIds,
            List<TradeItemSelection> myItems,
            List<TradeItemSelection> theirItems,
            String note) {
    }

    public record UpdateTradeStatusRequest(
            @NotBlank String status) {
    }
}
