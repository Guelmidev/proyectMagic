package com.canjemtg.dto;

import com.canjemtg.dto.DeckDtos.DeckDto;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class SocialDtos {

    private SocialDtos() {
    }

    public record FriendSummaryDto(
            Long userId,
            String handle,
            Double reputation,
            Integer shipmentsCount,
            BigDecimal collectionValueEur,
            Integer totalCopies,
            Integer uniqueCards,
            Integer decksCount,
            String relationStatus, // ME, ACCEPTED, PENDING_IN, PENDING_OUT, NONE
            Long friendshipId,
            boolean isMe) {
    }

    public record SocialOverviewDto(
            List<FriendSummaryDto> friends,
            List<FriendSummaryDto> incomingRequests,
            List<FriendSummaryDto> outgoingRequests,
            List<FriendSummaryDto> ranking) {
    }

    public record FriendRequestCreate(
            @NotBlank String handleOrEmail) {
    }

    public record DirectMessageDto(
            Long id,
            Long senderId,
            String senderHandle,
            Long recipientId,
            String recipientHandle,
            String content,
            LocalDateTime createdAt,
            boolean mine) {
    }

    public record SendMessageRequest(
            @NotBlank String content) {
    }

    public record FriendCollectionItemDto(
            Long cardId,
            String name,
            String setCode,
            String rarity,
            Double cmc,
            List<String> mana,
            String typeLine,
            String imageNormalUrl,
            String imageSmallUrl,
            Integer quantity,
            String conditionGrade,
            BigDecimal unitPriceEur,
            BigDecimal totalValueEur,
            List<String> usedInDecks,
            Integer deckCount) {
    }

    public record FriendCollectionResponse(
            FriendSummaryDto user,
            List<FriendCollectionItemDto> items) {
    }

    public record FriendDecksResponse(
            FriendSummaryDto user,
            List<DeckDto> decks) {
    }
}
