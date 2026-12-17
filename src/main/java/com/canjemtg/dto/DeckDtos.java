package com.canjemtg.dto;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.util.List;

public final class DeckDtos {

    private DeckDtos() {
    }

    public record DeckCreateRequest(
            @NotBlank String name,
            @NotBlank String format) {
    }

    public record DeckUpdateRequest(
            @NotBlank String name,
            @NotBlank String format,
            String coverImageUrl) {
    }

    public record DeckCardChangeRequest(
            Long cardId,
            Integer delta) {
    }

    public record DeckCardCategoryRequest(
            @NotBlank String category) {
    }

    public record DeckCardDto(
            Long deckCardId,
            Long cardId,
            String name,
            String setCode,
            Double cmc,
            List<String> mana,
            String typeLine,
            BigDecimal priceEur,
            String oracleText,
            String imageNormalUrl,
            String imageSmallUrl,
            Integer quantity,
            Integer ownedQty,
            List<String> formats,
            String category) {
    }

    public record DeckImportRequest(
            @NotBlank String deckList) {
    }

    public record DeckImportUrlRequest(
            @NotBlank String url) {
    }

    public record DeckImportResultDto(
            DeckDto deck,
            int importedCount,
            List<String> notFound) {
    }

    public record DeckOptimizeResultDto(
            DeckDto deck,
            int swappedCount,
            BigDecimal savedEur) {
    }

    public record DeckComboDto(
            String id,
            List<String> cards,
            List<String> missingCards,
            String prerequisites,
            String steps,
            List<String> produces,
            String url) {
    }

    public record DeckCombosResponse(
            List<DeckComboDto> included,
            List<DeckComboDto> almostIncluded) {
    }

    public record DeckGroupDto(
            String title,
            List<DeckCardDto> cards) {
    }

    public record DeckDto(
            Long id,
            String name,
            String format,
            String coverImageUrl,
            List<DeckGroupDto> groups) {
    }

    public record DeckTokenDto(
            String scryfallId,
            String name,
            String typeLine,
            String oracleText,
            String power,
            String toughness,
            List<String> colors,
            String imageNormalUrl,
            String imageSmallUrl,
            List<String> createdBy) {
    }
}
