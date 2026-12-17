package com.canjemtg.controller;

import com.canjemtg.dto.CartOrderDtos.*;
import com.canjemtg.service.CartOrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Tag(name = "Cesta y Pedidos", description = "Gestión de cesta agrupada por vendedor y tramitación de pedidos")
public class CartOrderController {

    private final CartOrderService cartOrderService;

    @GetMapping("/api/cart")
    @Operation(summary = "Consultar cesta actual")
    public CartSummaryDto getCart(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.getCart(token);
    }

    @PostMapping("/api/cart/items")
    @Operation(summary = "Añadir una carta a la cesta")
    public CartSummaryDto addItem(
            @RequestBody AddCartItemRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.addToCart(request, token);
    }

    @PatchMapping("/api/cart/items/{itemId}")
    @Operation(summary = "Modificar cantidad de un artículo en la cesta")
    public CartSummaryDto updateItem(
            @PathVariable Long itemId,
            @RequestBody UpdateCartItemRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.updateCartItem(itemId, request, token);
    }

    @DeleteMapping("/api/cart")
    @Operation(summary = "Vaciar completamente la cesta/bandeja")
    public CartSummaryDto clearCart(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.clearCart(token);
    }

    @PostMapping("/api/cart/optimize")
    @Operation(summary = "Agrupar toda la cesta en un único vendedor")
    public CartSummaryDto optimize(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.optimizeCartSellers(token);
    }

    @PostMapping("/api/cart/missing-from-deck/{deckId}")
    @Operation(summary = "Añadir a la cesta solo las cartas faltantes de un mazo")
    public MissingDeckCardsResultDto addMissingFromDeck(
            @PathVariable Long deckId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.addMissingFromDeck(deckId, token);
    }

    @PostMapping("/api/cart/checkout")
    @Operation(summary = "Tramitar pedido y transferir cartas al inventario")
    public CheckoutResponse checkout(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.checkout(token);
    }

    @GetMapping("/api/orders")
    @Operation(summary = "Listar historial de pedidos del usuario")
    public List<OrderDto> listOrders(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cartOrderService.listOrders(token);
    }
}
