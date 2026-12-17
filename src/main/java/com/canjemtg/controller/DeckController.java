package com.canjemtg.controller;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.DeckDtos.DeckCardCategoryRequest;
import com.canjemtg.dto.DeckDtos.DeckCardChangeRequest;
import com.canjemtg.dto.DeckDtos.DeckCombosResponse;
import com.canjemtg.dto.DeckDtos.DeckCreateRequest;
import com.canjemtg.dto.DeckDtos.DeckDto;
import com.canjemtg.dto.DeckDtos.DeckImportRequest;
import com.canjemtg.dto.DeckDtos.DeckImportResultDto;
import com.canjemtg.dto.DeckDtos.DeckImportUrlRequest;
import com.canjemtg.dto.DeckDtos.DeckOptimizeResultDto;
import com.canjemtg.dto.DeckDtos.DeckTokenDto;
import com.canjemtg.dto.DeckDtos.DeckUpdateRequest;
import com.canjemtg.service.DeckService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/decks")
@RequiredArgsConstructor
@Tag(name = "Mazos", description = "Gestión de mazos MTG por formato")
public class DeckController {

    private final DeckService deckService;

    @GetMapping
    @Operation(summary = "Listar mazos del usuario")
    public List<DeckDto> listDecks(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.listDecks(token);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Crear un nuevo mazo")
    public DeckDto createDeck(
            @Valid @RequestBody DeckCreateRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.createDeck(request, token);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Actualizar nombre o formato de un mazo")
    public DeckDto updateDeck(
            @PathVariable Long id,
            @Valid @RequestBody DeckUpdateRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.updateDeck(id, request, token);
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Eliminar un mazo")
    public ResponseEntity<Void> deleteDeck(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        deckService.deleteDeck(id, token);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/cards")
    @Operation(summary = "Añadir o ajustar cantidad de una carta en el mazo")
    public DeckDto changeCardQty(
            @PathVariable Long id,
            @RequestBody DeckCardChangeRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.changeCardQty(id, request, token);
    }

    @PatchMapping("/{id}/cards/{deckCardId}/category")
    @Operation(summary = "Cambiar la categoría de una carta dentro del mazo (p. ej. Commander, Ramp, Removal)")
    public DeckDto updateCardCategory(
            @PathVariable Long id,
            @PathVariable Long deckCardId,
            @Valid @RequestBody DeckCardCategoryRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.updateCardCategory(id, deckCardId, request, token);
    }

    @PostMapping("/{id}/cards/{deckCardId}/print")
    @Operation(summary = "Cambiar la edición/arte de una carta dentro del mazo")
    public DeckDto swapCardPrint(
            @PathVariable Long id,
            @PathVariable Long deckCardId,
            @RequestBody CardDto chosenPrint,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.swapCardPrint(id, deckCardId, chosenPrint, token);
    }

    @PostMapping("/{id}/import")
    @Operation(summary = "Importar lista de cartas en texto al mazo")
    public DeckImportResultDto importDeckList(
            @PathVariable Long id,
            @Valid @RequestBody DeckImportRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.importDeckList(id, request, token);
    }

    @GetMapping("/{id}/tokens")
    @Operation(summary = "Listar los tokens y emblemas generados por las cartas del mazo")
    public List<DeckTokenDto> getDeckTokens(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.getDeckTokens(id, token);
    }

    @PostMapping("/{id}/add-missing-to-inventory")
    @Operation(summary = "Añadir en bloque todas las cartas faltantes del mazo a Mi Colección")
    public DeckDto addMissingToInventory(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.addMissingToInventory(id, token);
    }

    @PostMapping("/import-url")
    @Operation(summary = "Importar un mazo nuevo desde una URL de Archidekt o Moxfield")
    public DeckImportResultDto importDeckFromUrl(
            @Valid @RequestBody DeckImportUrlRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.importDeckFromUrl(request.url(), token);
    }

    @PostMapping("/{id}/clone")
    @Operation(summary = "Clonar un mazo existente")
    public DeckDto cloneDeck(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.cloneDeck(id, token);
    }

    @PostMapping("/{id}/optimize-printings")
    @Operation(summary = "Cambiar las cartas del mazo a sus ediciones más baratas en EUR")
    public DeckOptimizeResultDto optimizePrintings(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.optimizePrintings(id, token);
    }

    @GetMapping("/{id}/combos")
    @Operation(summary = "Detectar combos del mazo usando Commander Spellbook")
    public DeckCombosResponse getDeckCombos(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return deckService.getDeckCombos(id, token);
    }
}
