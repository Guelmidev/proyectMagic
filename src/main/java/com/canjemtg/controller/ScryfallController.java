package com.canjemtg.controller;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.service.ScryfallService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/scryfall")
@Tag(name = "Scryfall", description = "Búsqueda en directo en Scryfall e importación al catálogo local")
public class ScryfallController {

    private final ScryfallService scryfallService;

    public ScryfallController(ScryfallService scryfallService) {
        this.scryfallService = scryfallService;
    }

    @GetMapping("/search")
    @Operation(summary = "Buscar cartas en tiempo real mediante la API de Scryfall")
    public List<CardDto> search(@RequestParam String q) {
        return scryfallService.searchLive(q);
    }

    @PostMapping("/import")
    @Operation(summary = "Importar una carta de Scryfall al catálogo local H2")
    public CardDto importCard(@RequestBody CardDto dto) {
        return scryfallService.importCard(dto);
    }
}
