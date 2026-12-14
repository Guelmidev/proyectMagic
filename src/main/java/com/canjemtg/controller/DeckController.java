package com.canjemtg.controller;

import com.canjemtg.dto.DeckDtos.DeckCardChangeRequest;
import com.canjemtg.dto.DeckDtos.DeckCreateRequest;
import com.canjemtg.dto.DeckDtos.DeckDto;
import com.canjemtg.dto.DeckDtos.DeckUpdateRequest;
import com.canjemtg.service.DeckService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/decks")
@Tag(name = "Mazos", description = "Gestión de mazos MTG por formato")
public class DeckController {

    private final DeckService deckService;

    public DeckController(DeckService deckService) {
        this.deckService = deckService;
    }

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
}
