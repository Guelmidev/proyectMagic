package com.canjemtg.service;

import com.canjemtg.dto.TradeDtos.CreateTradeRequest;
import com.canjemtg.dto.TradeDtos.TradeCardDto;
import com.canjemtg.dto.TradeDtos.TradeProposalDto;
import com.canjemtg.dto.TradeDtos.TradeWorkbenchResponse;
import com.canjemtg.dto.TradeDtos.UpdateTradeStatusRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.TradeItem;
import com.canjemtg.entity.TradeProposal;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.TradeProposalRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class TradeService {

    private static final String DEFAULT_PARTNER = "@iker_mtg";
    private static final Set<String> VALID_STATUSES = Set.of("PENDIENTE", "ACEPTADO", "RECHAZADO");
    private static final List<String> PARTNER_SHOWCASE_NAMES = List.of(
            "The One Ring",
            "Rhystic Study",
            "Fierce Guardianship",
            "Psychic Frog",
            "Force of Will",
            "Mana Drain"
    );

    private final TradeProposalRepository tradeProposalRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final CardRepository cardRepository;
    private final AuthService authService;

    @Transactional(readOnly = true)
    public TradeWorkbenchResponse getWorkbench(String token) {
        AppUser user = authService.resolveUser(token);

        List<InventoryItem> inventory = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        List<TradeCardDto> myCards;
        if (!inventory.isEmpty()) {
            myCards = inventory.stream()
                    .map(inv -> toTradeCardDto(inv.getCard(), inv.getConditionGrade(), inv.getUnitPrice()))
                    .toList();
        } else {
            myCards = cardRepository.findAll().stream()
                    .limit(6)
                    .map(card -> toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur()))
                    .toList();
        }

        List<TradeCardDto> theirCards = new ArrayList<>();
        for (String cardName : PARTNER_SHOWCASE_NAMES) {
            Optional<Card> found = cardRepository.findFirstByNameIgnoreCase(cardName);
            found.ifPresent(card -> theirCards.add(
                    toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur())));
        }
        if (theirCards.isEmpty()) {
            cardRepository.findAll().stream()
                    .limit(6)
                    .forEach(card -> theirCards.add(
                            toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur())));
        }

        List<TradeProposalDto> proposals = tradeProposalRepository.findByProposerOrderByCreatedAtDesc(user).stream()
                .map(this::toProposalDto)
                .toList();

        return new TradeWorkbenchResponse(DEFAULT_PARTNER, myCards, theirCards, proposals);
    }

    @Transactional
    public TradeProposalDto createProposal(CreateTradeRequest req, String token) {
        List<Long> rawMyIds = (req != null && req.myCardIds() != null) ? req.myCardIds() : List.of();
        List<Long> rawTheirIds = (req != null && req.theirCardIds() != null) ? req.theirCardIds() : List.of();

        Set<Long> myIds = rawMyIds.stream()
                .filter(Objects::nonNull)
                .collect(LinkedHashSet::new, Set::add, Set::addAll);
        Set<Long> theirIds = rawTheirIds.stream()
                .filter(Objects::nonNull)
                .collect(LinkedHashSet::new, Set::add, Set::addAll);

        if (myIds.isEmpty() || theirIds.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debes seleccionar al menos una carta tuya y una carta del otro jugador");
        }

        AppUser user = authService.resolveUser(token);
        String partner = (req != null && req.partnerHandle() != null && !req.partnerHandle().isBlank())
                ? req.partnerHandle().trim()
                : DEFAULT_PARTNER;

        TradeProposal proposal = new TradeProposal();
        proposal.setProposer(user);
        proposal.setPartnerHandle(partner);
        proposal.setStatus("PENDIENTE");

        BigDecimal myTotal = BigDecimal.ZERO;
        for (Long cardId : myIds) {
            Card card = cardRepository.findById(cardId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada: " + cardId));
            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
            proposal.addItem(new TradeItem(proposal, card, "MINE", card.getConditionGrade(), price));
            myTotal = myTotal.add(price);
        }

        BigDecimal theirTotal = BigDecimal.ZERO;
        for (Long cardId : theirIds) {
            Card card = cardRepository.findById(cardId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada: " + cardId));
            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
            proposal.addItem(new TradeItem(proposal, card, "THEIRS", card.getConditionGrade(), price));
            theirTotal = theirTotal.add(price);
        }

        proposal.setMyTotal(myTotal.setScale(2, RoundingMode.HALF_UP));
        proposal.setTheirTotal(theirTotal.setScale(2, RoundingMode.HALF_UP));

        TradeProposal saved = tradeProposalRepository.save(proposal);
        return toProposalDto(saved);
    }

    @Transactional
    public TradeProposalDto updateStatus(Long proposalId, UpdateTradeStatusRequest req, String token) {
        if (req == null || req.status() == null || req.status().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Estado de intercambio requerido");
        }

        String normalized = req.status().trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Estado inválido. Valores permitidos: PENDIENTE, ACEPTADO, RECHAZADO");
        }

        AppUser user = authService.resolveUser(token);
        TradeProposal proposal = tradeProposalRepository.findByIdAndProposer(proposalId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Propuesta de cambio no encontrada"));

        if ("ACEPTADO".equalsIgnoreCase(proposal.getStatus())
                || "RECHAZADO".equalsIgnoreCase(proposal.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No se puede modificar una propuesta ya cerrada");
        }

        proposal.setStatus(normalized);
        TradeProposal saved = tradeProposalRepository.save(proposal);
        return toProposalDto(saved);
    }

    private TradeCardDto toTradeCardDto(Card card, String conditionGrade, BigDecimal priceEur) {
        return new TradeCardDto(
                card.getId(),
                card.getName(),
                card.getSetCode(),
                conditionGrade != null ? conditionGrade : "NM",
                priceEur != null ? priceEur.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                card.getImageSmallUrl(),
                card.getImageNormalUrl()
        );
    }

    private TradeProposalDto toProposalDto(TradeProposal proposal) {
        int myCount = 0;
        int theirCount = 0;
        for (TradeItem item : proposal.getItems()) {
            if ("MINE".equalsIgnoreCase(item.getSide())) {
                myCount++;
            } else if ("THEIRS".equalsIgnoreCase(item.getSide())) {
                theirCount++;
            }
        }
        return new TradeProposalDto(
                proposal.getId(),
                proposal.getPartnerHandle(),
                proposal.getStatus(),
                proposal.getMyTotal() != null ? proposal.getMyTotal().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                proposal.getTheirTotal() != null ? proposal.getTheirTotal().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                proposal.getCreatedAt(),
                myCount,
                theirCount
        );
    }
}
