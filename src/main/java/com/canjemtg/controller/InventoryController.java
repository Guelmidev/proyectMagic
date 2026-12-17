package com.canjemtg.controller;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.InventoryDtos.AddInventoryRequest;
import com.canjemtg.dto.InventoryDtos.CsvImportRequest;
import com.canjemtg.dto.InventoryDtos.CsvImportResultDto;
import com.canjemtg.dto.InventoryDtos.InventoryResponse;
import com.canjemtg.dto.InventoryDtos.UpdateInventoryQtyRequest;
import com.canjemtg.dto.InventoryDtos.WishlistToggleResponse;
import com.canjemtg.service.InventoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Tag(name = "Colección y Deseados", description = "Inventario de cartas, KPIs y lista de deseados")
public class InventoryController {

    private final InventoryService inventoryService;

    @GetMapping("/api/inventory")
    @Operation(summary = "Obtener inventario, KPIs y evolución de cartera")
    public InventoryResponse getInventory(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.getInventory(token);
    }

    @PostMapping("/api/inventory")
    @Operation(summary = "Añadir cartas al inventario")
    public InventoryResponse addInventoryItem(
            @RequestBody AddInventoryRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.addInventoryItem(request, token);
    }

    @PatchMapping("/api/inventory/{itemId}")
    @Operation(summary = "Actualizar cantidad de un registro del inventario")
    public InventoryResponse updateInventoryQty(
            @PathVariable Long itemId,
            @RequestBody UpdateInventoryQtyRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.updateInventoryQty(itemId, request, token);
    }

    @DeleteMapping("/api/inventory/{itemId}")
    @Operation(summary = "Eliminar una línea del inventario")
    public InventoryResponse deleteInventoryItem(
            @PathVariable Long itemId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.deleteInventoryItem(itemId, token);
    }

    @PostMapping("/api/inventory/{itemId}/print")
    @Operation(summary = "Cambiar la edición/set de una carta en el inventario")
    public InventoryResponse swapInventoryPrint(
            @PathVariable Long itemId,
            @RequestBody CardDto chosenPrint,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.swapInventoryPrint(itemId, chosenPrint, token);
    }

    @GetMapping(value = "/api/inventory/export.csv", produces = "text/csv; charset=UTF-8")
    @Operation(summary = "Exportar colección en formato CSV")
    public ResponseEntity<String> exportInventoryCsv(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        String csv = inventoryService.exportInventoryCsv(token);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"canje-mtg-coleccion.csv\"")
                .body(csv);
    }

    @PostMapping("/api/inventory/import-csv")
    @Operation(summary = "Importar cartas al inventario desde CSV")
    public CsvImportResultDto importInventoryCsv(
            @Valid @RequestBody CsvImportRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.importInventoryCsv(request, token);
    }

    @GetMapping("/api/wishlist")
    @Operation(summary = "Listar IDs de cartas en lista de deseados")
    public List<Long> getWishlist(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.getWishlistCardIds(token);
    }

    @GetMapping("/api/wishlist/cards")
    @Operation(summary = "Listar cartas completas en la lista de deseados")
    public List<CardDto> getWishlistCards(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.getWishlistCards(token);
    }

    @PostMapping("/api/wishlist/{cardId}/toggle")
    @Operation(summary = "Alternar una carta en la lista de deseados")
    public WishlistToggleResponse toggleWishlist(
            @PathVariable Long cardId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return inventoryService.toggleWishlist(cardId, token);
    }
}
