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
            Integer myItemsCount,
            Integer theirItemsCount,
            List<String> myCardNames,
            List<String> theirCardNames,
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

    public record CreateTradeRequest(
            String partnerHandle,
            List<Long> myCardIds,
            List<Long> theirCardIds) {
    }

    public record UpdateTradeStatusRequest(
            @NotBlank String status) {
    }
}
