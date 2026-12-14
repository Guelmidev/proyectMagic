package com.canjemtg.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class CartOrderDtos {

    private CartOrderDtos() {
    }

    public record AddCartItemRequest(
            Long cardId,
            String seller,
            String conditionGrade,
            BigDecimal unitPrice,
            Integer quantity) {
    }

    public record UpdateCartItemRequest(
            Integer delta) {
    }

    public record CartItemDto(
            Long id,
            Long cardId,
            String name,
            String setCode,
            String seller,
            String conditionGrade,
            BigDecimal unitPrice,
            Integer quantity) {
    }

    public record CartSummaryDto(
            List<CartItemDto> items,
            BigDecimal subtotal,
            BigDecimal shippingCost,
            BigDecimal total,
            Integer packageCount,
            Integer sellerCount,
            Integer totalUnits) {
    }

    public record MissingDeckCardsResultDto(
            Integer addedCopies,
            CartSummaryDto cart) {
    }

    public record OrderItemDto(
            String cardName,
            String setCode,
            String seller,
            String conditionGrade,
            Integer quantity,
            BigDecimal unitPrice) {
    }

    public record OrderDto(
            Long id,
            BigDecimal subtotal,
            BigDecimal shippingCost,
            BigDecimal total,
            Integer packageCount,
            String status,
            LocalDateTime createdAt,
            List<OrderItemDto> items) {
    }

    public record CheckoutResponse(
            Long orderId,
            String message,
            CartSummaryDto cart) {
    }
}
