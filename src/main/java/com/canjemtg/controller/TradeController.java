package com.canjemtg.controller;

import com.canjemtg.dto.TradeDtos.CreateTradeRequest;
import com.canjemtg.dto.TradeDtos.TradeProposalDto;
import com.canjemtg.dto.TradeDtos.TradeWorkbenchResponse;
import com.canjemtg.dto.TradeDtos.UpdateTradeStatusRequest;
import com.canjemtg.service.TradeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trades")
@RequiredArgsConstructor
@Tag(name = "Intercambios", description = "Mesa de trueque y propuestas persistidas en H2")
public class TradeController {

    private final TradeService tradeService;

    @GetMapping("/workbench")
    @Operation(summary = "Cargar mesa de intercambio y propuestas (enviadas y recibidas)")
    public TradeWorkbenchResponse getWorkbench(
            @RequestParam(required = false) String partner,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return tradeService.getWorkbench(token, partner);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Crear una nueva propuesta de intercambio")
    public TradeProposalDto createProposal(
            @RequestBody CreateTradeRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return tradeService.createProposal(request, token);
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Cambiar estado de una propuesta (PENDIENTE, ACEPTADO, RECHAZADO)")
    public TradeProposalDto updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTradeStatusRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return tradeService.updateStatus(id, request, token);
    }
}
