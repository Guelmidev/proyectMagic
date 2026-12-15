package com.canjemtg.controller;

import com.canjemtg.dto.CardDtos.CardDetailDto;
import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.service.CardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cards")
@RequiredArgsConstructor
@Tag(name = "Catálogo de Cartas", description = "Consulta y filtrado del mercado local de cartas")
public class CardController {

    private final CardService cardService;

    @GetMapping
    @Operation(summary = "Listar cartas del catálogo con filtros y ordenación")
    public List<CardDto> listCards(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String tag,
            @RequestParam(defaultValue = "price") String sort,
            @RequestParam(defaultValue = "desc") String dir,
            @RequestParam(defaultValue = "60") int limit,
            @RequestParam(defaultValue = "false") boolean fallbackScryfall) {
        return cardService.listCards(q, tag, sort, dir, limit, fallbackScryfall);
    }

    @GetMapping("/random")
    @Operation(summary = "Obtener una muestra aleatoria de cartas del catálogo")
    public List<CardDto> getRandomCards(
            @RequestParam(defaultValue = "16") int limit) {
        return cardService.getRandomCards(limit);
    }

    @GetMapping("/feed")
    @Operation(summary = "Obtener feed curado de cartas por modo (for_you, popular, random, movers, bargains)")
    public List<CardDto> getFeedCards(
            @RequestParam(defaultValue = "for_you") String mode,
            @RequestParam(defaultValue = "24") int limit,
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "false") boolean shuffle,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cardService.getFeedCards(mode, limit, offset, shuffle, token);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Obtener detalle y ofertas de una carta por ID")
    public CardDetailDto getCardDetail(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return cardService.getCardDetail(id, token);
    }
}
