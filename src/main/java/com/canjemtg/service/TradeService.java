package com.canjemtg.service;

import com.canjemtg.dto.TradeDtos.CreateTradeRequest;
import com.canjemtg.dto.TradeDtos.TradeCardDto;
import com.canjemtg.dto.TradeDtos.TradeItemSelection;
import com.canjemtg.dto.TradeDtos.TradeLineItemDto;
import com.canjemtg.dto.TradeDtos.TradeProposalDto;
import com.canjemtg.dto.TradeDtos.TradeWorkbenchResponse;
import com.canjemtg.dto.TradeDtos.UpdateTradeStatusRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.Friendship;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.TradeItem;
import com.canjemtg.entity.TradeProposal;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.FriendshipRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.TradeProposalRepository;
import com.canjemtg.websocket.SocialWebSocketHandler;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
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
    private final AppUserRepository appUserRepository;
    private final FriendshipRepository friendshipRepository;
    private final AuthService authService;
    private final SocialWebSocketHandler socialWebSocketHandler;

    @Transactional(readOnly = true)
    public TradeWorkbenchResponse getWorkbench(String token) {
        return getWorkbench(token, null);
    }

    @Transactional(readOnly = true)
    public TradeWorkbenchResponse getWorkbench(String token, String requestedPartner) {
        AppUser user = authService.resolveUser(token);

        List<String> availablePartners = friendshipRepository.findAllInvolving(user).stream()
                .filter(f -> "ACCEPTED".equalsIgnoreCase(f.getStatus()))
                .map(f -> f.getRequester().getId().equals(user.getId()) ? f.getAddressee() : f.getRequester())
                .map(AppUser::getHandle)
                .filter(Objects::nonNull)
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .toList();

        String activePartner = normalizeHandle(requestedPartner);
        if (activePartner == null || activePartner.equalsIgnoreCase(user.getHandle())) {
            activePartner = !availablePartners.isEmpty() ? availablePartners.get(0) : DEFAULT_PARTNER;
        }

        List<InventoryItem> inventory = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        List<TradeCardDto> myCards;
        if (!inventory.isEmpty()) {
            myCards = inventory.stream()
                    .filter(inv -> inv.getCard() != null && inv.getQuantity() != null && inv.getQuantity() > 0)
                    .map(inv -> toTradeCardDto(inv.getCard(), inv.getConditionGrade(),
                            inv.getCard().getPriceEur() != null ? inv.getCard().getPriceEur() : inv.getUnitPrice(),
                            inv.getQuantity()))
                    .toList();
        } else {
            myCards = cardRepository.findAll().stream()
                    .limit(6)
                    .map(card -> toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur(), 1))
                    .toList();
        }

        List<TradeCardDto> theirCards = new ArrayList<>();
        Optional<AppUser> partnerUserOpt = appUserRepository.findByHandleIgnoreCase(activePartner);
        if (partnerUserOpt.isPresent()) {
            List<InventoryItem> partnerInv = inventoryItemRepository.findByOwnerOrderByIdAsc(partnerUserOpt.get());
            for (InventoryItem inv : partnerInv) {
                if (inv.getCard() != null && inv.getQuantity() != null && inv.getQuantity() > 0) {
                    theirCards.add(toTradeCardDto(inv.getCard(), inv.getConditionGrade(),
                            inv.getCard().getPriceEur() != null ? inv.getCard().getPriceEur() : inv.getUnitPrice(),
                            inv.getQuantity()));
                }
            }
        }
        if (theirCards.isEmpty() && partnerUserOpt.isEmpty()) {
            for (String cardName : PARTNER_SHOWCASE_NAMES) {
                Optional<Card> found = cardRepository.findFirstByNameIgnoreCase(cardName);
                found.ifPresent(card -> theirCards.add(
                        toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur(), 1)));
            }
        }
        if (theirCards.isEmpty() && partnerUserOpt.isEmpty()) {
            cardRepository.findAll().stream()
                    .limit(6)
                    .forEach(card -> theirCards.add(
                            toTradeCardDto(card, card.getConditionGrade(), card.getPriceEur(), 1)));
        }

        List<TradeProposalDto> proposals = tradeProposalRepository
                .findByProposerOrPartnerHandleIgnoreCaseOrderByCreatedAtDesc(user, user.getHandle())
                .stream()
                .map(p -> toProposalDto(p, user))
                .toList();

        return new TradeWorkbenchResponse(activePartner, availablePartners, myCards, theirCards, proposals);
    }

    @Transactional
    public TradeProposalDto createProposal(CreateTradeRequest req, String token) {
        Map<Long, Integer> mySelections = normalizeSelections(
                req != null ? req.myItems() : null,
                req != null ? req.myCardIds() : null);
        Map<Long, Integer> theirSelections = normalizeSelections(
                req != null ? req.theirItems() : null,
                req != null ? req.theirCardIds() : null);

        if (mySelections.isEmpty() || theirSelections.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debes seleccionar al menos una carta tuya y una carta del otro jugador");
        }

        AppUser user = authService.resolveUser(token);
        String partner = normalizeHandle(req != null ? req.partnerHandle() : null);
        if (partner == null) {
            partner = DEFAULT_PARTNER;
        }
        if (partner.equalsIgnoreCase(user.getHandle())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No puedes enviarte una propuesta de intercambio a ti mismo");
        }

        String note = (req != null && req.note() != null && !req.note().isBlank())
                ? req.note().trim().substring(0, Math.min(400, req.note().trim().length()))
                : null;

        TradeProposal proposal = new TradeProposal();
        proposal.setProposer(user);
        proposal.setPartnerHandle(partner);
        proposal.setStatus("PENDIENTE");
        proposal.setNote(note);

        BigDecimal myTotal = BigDecimal.ZERO;
        int myCount = 0;
        for (Map.Entry<Long, Integer> entry : mySelections.entrySet()) {
            Card card = cardRepository.findById(entry.getKey())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada: " + entry.getKey()));
            int qty = entry.getValue();
            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
            proposal.addItem(new TradeItem(proposal, card, "MINE", card.getConditionGrade(), price, qty));
            myTotal = myTotal.add(price.multiply(BigDecimal.valueOf(qty)));
            myCount += qty;
        }

        BigDecimal theirTotal = BigDecimal.ZERO;
        int theirCount = 0;
        for (Map.Entry<Long, Integer> entry : theirSelections.entrySet()) {
            Card card = cardRepository.findById(entry.getKey())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada: " + entry.getKey()));
            int qty = entry.getValue();
            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO;
            proposal.addItem(new TradeItem(proposal, card, "THEIRS", card.getConditionGrade(), price, qty));
            theirTotal = theirTotal.add(price.multiply(BigDecimal.valueOf(qty)));
            theirCount += qty;
        }

        proposal.setMyTotal(myTotal.setScale(2, RoundingMode.HALF_UP));
        proposal.setTheirTotal(theirTotal.setScale(2, RoundingMode.HALF_UP));

        TradeProposal saved = tradeProposalRepository.save(proposal);
        int finalMyCount = myCount;
        int finalTheirCount = theirCount;
        appUserRepository.findByHandleIgnoreCase(partner).ifPresent(partnerUser -> {
            if (!partnerUser.getId().equals(user.getId())) {
                socialWebSocketHandler.pushTradeUpdate(partnerUser.getId(), Map.of(
                        "event", "trade_created",
                        "proposalId", saved.getId(),
                        "status", saved.getStatus(),
                        "actorHandle", user.getHandle(),
                        "summary", user.getHandle() + " ofrece " + finalMyCount + " carta(s) por " + finalTheirCount + " tuya(s)"
                ));
            }
        });
        return toProposalDto(saved, user);
    }

    private Map<Long, Integer> normalizeSelections(List<TradeItemSelection> items, List<Long> fallbackIds) {
        Map<Long, Integer> map = new LinkedHashMap<>();
        if (items != null && !items.isEmpty()) {
            for (TradeItemSelection sel : items) {
                if (sel != null && sel.cardId() != null) {
                    int qty = sel.quantity() != null ? Math.max(1, Math.min(99, sel.quantity())) : 1;
                    map.merge(sel.cardId(), qty, (a, b) -> Math.min(99, a + b));
                }
            }
            return map;
        }
        if (fallbackIds != null) {
            for (Long id : fallbackIds) {
                if (id != null) {
                    map.putIfAbsent(id, 1);
                }
            }
        }
        return map;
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
        TradeProposal proposal = tradeProposalRepository.findById(proposalId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Propuesta de cambio no encontrada"));

        boolean isProposer = proposal.getProposer() != null && proposal.getProposer().getId().equals(user.getId());
        boolean isPartner = proposal.getPartnerHandle() != null
                && proposal.getPartnerHandle().equalsIgnoreCase(user.getHandle());

        if (!isProposer && !isPartner) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Propuesta de cambio no encontrada");
        }

        if ("ACEPTADO".equalsIgnoreCase(proposal.getStatus())
                || "RECHAZADO".equalsIgnoreCase(proposal.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No se puede modificar una propuesta ya cerrada");
        }

        Optional<AppUser> partnerUserOpt = appUserRepository.findByHandleIgnoreCase(proposal.getPartnerHandle());
        boolean hasRealPartner = partnerUserOpt.isPresent()
                && !partnerUserOpt.get().getId().equals(proposal.getProposer().getId());

        if ("ACEPTADO".equals(normalized) && hasRealPartner) {
            if (!isPartner) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Solo " + proposal.getPartnerHandle() + " puede aceptar esta propuesta de intercambio");
            }
            transferInventoryForTrade(proposal, proposal.getProposer(), partnerUserOpt.get());
        }

        proposal.setStatus(normalized);
        if ("ACEPTADO".equals(normalized) || "RECHAZADO".equals(normalized)) {
            proposal.setResolvedAt(LocalDateTime.now());
        }
        TradeProposal saved = tradeProposalRepository.save(proposal);

        Long otherUserId = null;
        if (isProposer && partnerUserOpt.isPresent()) {
            otherUserId = partnerUserOpt.get().getId();
        } else if (isPartner && proposal.getProposer() != null) {
            otherUserId = proposal.getProposer().getId();
        }
        if (otherUserId != null && !otherUserId.equals(user.getId())) {
            socialWebSocketHandler.pushTradeUpdate(otherUserId, Map.of(
                    "event", "trade_status_changed",
                    "proposalId", saved.getId(),
                    "status", saved.getStatus(),
                    "actorHandle", user.getHandle(),
                    "summary", "Estado actualizado a " + saved.getStatus()
            ));
        }
        return toProposalDto(saved, user);
    }

    private void transferInventoryForTrade(TradeProposal proposal, AppUser proposer, AppUser partner) {
        List<TradeItem> proposerCards = new ArrayList<>();
        List<TradeItem> partnerCards = new ArrayList<>();
        for (TradeItem item : proposal.getItems()) {
            if ("MINE".equalsIgnoreCase(item.getSide())) {
                proposerCards.add(item);
            } else if ("THEIRS".equalsIgnoreCase(item.getSide())) {
                partnerCards.add(item);
            }
        }

        // 1. Validate both sides have the cards (and quantities) in their inventories
        for (TradeItem item : proposerCards) {
            requireInventoryCopies(proposer, item.getCard(), item.getEffectiveQuantity());
        }
        for (TradeItem item : partnerCards) {
            requireInventoryCopies(partner, item.getCard(), item.getEffectiveQuantity());
        }

        // 2. Execute atomic transfers
        for (TradeItem item : proposerCards) {
            transferCards(proposer, partner, item.getCard(), item.getConditionGrade(), item.getPriceEur(), item.getEffectiveQuantity());
        }
        for (TradeItem item : partnerCards) {
            transferCards(partner, proposer, item.getCard(), item.getConditionGrade(), item.getPriceEur(), item.getEffectiveQuantity());
        }

        proposer.setShipmentsCount((proposer.getShipmentsCount() != null ? proposer.getShipmentsCount() : 0) + 1);
        partner.setShipmentsCount((partner.getShipmentsCount() != null ? partner.getShipmentsCount() : 0) + 1);
        appUserRepository.save(proposer);
        appUserRepository.save(partner);
    }

    private InventoryItem requireInventoryCopies(AppUser owner, Card card, int requiredQty) {
        return inventoryItemRepository.findByOwnerOrderByIdAsc(owner).stream()
                .filter(inv -> inv.getCard() != null
                        && inv.getCard().getId().equals(card.getId())
                        && inv.getQuantity() != null
                        && inv.getQuantity() >= requiredQty)
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        owner.getHandle() + " ya no dispone de " + requiredQty + "x " + card.getName() + " en su colección"));
    }

    private void transferCards(AppUser from, AppUser to, Card card, String conditionGrade, BigDecimal unitPrice, int qty) {
        InventoryItem source = requireInventoryCopies(from, card, qty);
        String effectiveCondition = source.getConditionGrade() != null
                ? source.getConditionGrade()
                : (conditionGrade != null ? conditionGrade : "NM");
        BigDecimal effectivePrice = unitPrice != null
                ? unitPrice
                : (card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ZERO);

        int remaining = source.getQuantity() - qty;
        if (remaining <= 0) {
            inventoryItemRepository.delete(source);
        } else {
            source.setQuantity(remaining);
            inventoryItemRepository.save(source);
        }

        Optional<InventoryItem> destOpt = inventoryItemRepository
                .findFirstByOwnerAndCardAndConditionGradeOrderByIdAsc(to, card, effectiveCondition);
        if (destOpt.isPresent()) {
            InventoryItem dest = destOpt.get();
            dest.setQuantity(Math.min(999, (dest.getQuantity() != null ? dest.getQuantity() : 0) + qty));
            inventoryItemRepository.save(dest);
        } else {
            inventoryItemRepository.save(new InventoryItem(to, card, qty, effectiveCondition, effectivePrice));
        }
    }

    private String normalizeHandle(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.startsWith("@") ? trimmed : "@" + trimmed;
    }

    private TradeCardDto toTradeCardDto(Card card, String conditionGrade, BigDecimal priceEur, int availableQty) {
        return new TradeCardDto(
                card.getId(),
                card.getName(),
                card.getSetCode(),
                conditionGrade != null ? conditionGrade : "NM",
                priceEur != null ? priceEur.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                card.getImageSmallUrl(),
                card.getImageNormalUrl(),
                Math.max(1, availableQty)
        );
    }

    private TradeProposalDto toProposalDto(TradeProposal proposal, AppUser viewer) {
        List<String> proposerCardNames = new ArrayList<>();
        List<String> partnerCardNames = new ArrayList<>();
        List<TradeLineItemDto> proposerItems = new ArrayList<>();
        List<TradeLineItemDto> partnerItems = new ArrayList<>();
        int proposerTotalCopies = 0;
        int partnerTotalCopies = 0;

        for (TradeItem item : proposal.getItems()) {
            Card c = item.getCard();
            String cardName = c != null ? c.getName() : "Carta";
            int qty = item.getEffectiveQuantity();
            String label = qty > 1 ? qty + "x " + cardName : cardName;
            TradeLineItemDto lineDto = new TradeLineItemDto(
                    c != null ? c.getId() : null,
                    cardName,
                    c != null ? c.getSetCode() : "",
                    item.getConditionGrade() != null ? item.getConditionGrade() : "NM",
                    item.getPriceEur() != null ? item.getPriceEur().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                    qty,
                    c != null ? c.getImageSmallUrl() : null,
                    c != null ? c.getImageNormalUrl() : null
            );
            if ("MINE".equalsIgnoreCase(item.getSide())) {
                proposerCardNames.add(label);
                proposerItems.add(lineDto);
                proposerTotalCopies += qty;
            } else if ("THEIRS".equalsIgnoreCase(item.getSide())) {
                partnerCardNames.add(label);
                partnerItems.add(lineDto);
                partnerTotalCopies += qty;
            }
        }

        boolean isProposer = proposal.getProposer() != null && proposal.getProposer().getId().equals(viewer.getId());
        String direction = isProposer ? "SENT" : "RECEIVED";
        boolean isPending = "PENDIENTE".equalsIgnoreCase(proposal.getStatus());

        Optional<AppUser> partnerUserOpt = appUserRepository.findByHandleIgnoreCase(proposal.getPartnerHandle());
        boolean hasRealPartner = partnerUserOpt.isPresent()
                && proposal.getProposer() != null
                && !partnerUserOpt.get().getId().equals(proposal.getProposer().getId());

        boolean canAccept = isPending && (!isProposer || !hasRealPartner);
        boolean canReject = isPending;

        return new TradeProposalDto(
                proposal.getId(),
                proposal.getProposer() != null ? proposal.getProposer().getHandle() : "",
                proposal.getPartnerHandle(),
                direction,
                proposal.getStatus(),
                proposal.getMyTotal() != null ? proposal.getMyTotal().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                proposal.getTheirTotal() != null ? proposal.getTheirTotal().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                proposal.getCreatedAt(),
                proposal.getResolvedAt(),
                proposal.getNote(),
                proposerTotalCopies,
                partnerTotalCopies,
                proposerCardNames,
                partnerCardNames,
                proposerItems,
                partnerItems,
                canAccept,
                canReject
        );
    }
}
