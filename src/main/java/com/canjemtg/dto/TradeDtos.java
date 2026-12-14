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
            String partnerHandle,
            String status,
            BigDecimal myTotal,
            BigDecimal theirTotal,
            LocalDateTime createdAt,
            Integer myItemsCount,
            Integer theirItemsCount) {
    }

    public record TradeWorkbenchResponse(
            String partnerHandle,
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
