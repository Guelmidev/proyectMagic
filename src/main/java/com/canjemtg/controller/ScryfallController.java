package com.canjemtg.controller;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.CardDtos.SyncStatusDto;
import com.canjemtg.service.AuthService;
import com.canjemtg.service.ScryfallBulkSyncService;
import com.canjemtg.service.ScryfallService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/scryfall")
@RequiredArgsConstructor
@Tag(name = "Scryfall", description = "Búsqueda en directo en Scryfall e importación al catálogo local")
public class ScryfallController {

    private final ScryfallService scryfallService;
    private final ScryfallBulkSyncService scryfallBulkSyncService;
    private final AuthService authService;

    @GetMapping("/search")
    @Operation(summary = "Buscar cartas en tiempo real mediante la API de Scryfall")
    public List<CardDto> search(@RequestParam String q) {
        return scryfallService.searchLive(q);
    }

    @GetMapping("/prints")
    @Operation(summary = "Listar todas las ediciones y artes en papel de una carta por nombre exacto")
    public List<CardDto> listPrints(@RequestParam String name) {
        return scryfallService.listPrintsByName(name);
    }

    @PostMapping("/import")
    @Operation(summary = "Importar una carta de Scryfall al catálogo local H2 (requiere sesión)")
    public CardDto importCard(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestBody CardDto dto) {
        authService.requireUser(token);
        return scryfallService.importCard(dto);
    }

    @GetMapping("/sync/status")
    @Operation(summary = "Consultar el estado de la sincronización masiva de Scryfall oracle_cards")
    public SyncStatusDto getSyncStatus() {
        return scryfallBulkSyncService.getStatus();
    }

    @PostMapping("/sync")
    @Operation(summary = "Iniciar sincronización masiva de Scryfall oracle_cards en segundo plano (solo Admin)")
    public SyncStatusDto triggerSync(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestParam(defaultValue = "false") boolean force) {
        authService.requireAdmin(token);
        return scryfallBulkSyncService.triggerSyncAsync(force);
    }
}
