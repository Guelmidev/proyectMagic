package com.canjemtg.service;

import com.canjemtg.dto.InventoryDtos.AddInventoryRequest;
import com.canjemtg.dto.InventoryDtos.InventoryItemDto;
import com.canjemtg.dto.InventoryDtos.InventoryResponse;
import com.canjemtg.dto.InventoryDtos.PortfolioKpisDto;
import com.canjemtg.dto.InventoryDtos.PortfolioPointDto;
import com.canjemtg.dto.InventoryDtos.UpdateInventoryQtyRequest;
import com.canjemtg.dto.InventoryDtos.WishlistToggleResponse;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.PortfolioSnapshot;
import com.canjemtg.entity.WishlistItem;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.PortfolioSnapshotRepository;
import com.canjemtg.repository.WishlistItemRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class InventoryService {

    private final InventoryItemRepository inventoryItemRepository;
    private final WishlistItemRepository wishlistItemRepository;
    private final PortfolioSnapshotRepository portfolioSnapshotRepository;
    private final CardRepository cardRepository;
    private final AuthService authService;

    public InventoryService(
            InventoryItemRepository inventoryItemRepository,
            WishlistItemRepository wishlistItemRepository,
            PortfolioSnapshotRepository portfolioSnapshotRepository,
            CardRepository cardRepository,
            AuthService authService) {
        this.inventoryItemRepository = inventoryItemRepository;
        this.wishlistItemRepository = wishlistItemRepository;
        this.portfolioSnapshotRepository = portfolioSnapshotRepository;
        this.cardRepository = cardRepository;
        this.authService = authService;
    }

    @Transactional(readOnly = true)
    public InventoryResponse getInventory(String token) {
        AppUser user = authService.resolveUser(token);
        return buildInventoryResponse(user);
    }

    @Transactional
    public InventoryResponse addInventoryItem(AddInventoryRequest req, String token) {
        if (req == null || req.cardId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes indicar una carta válida");
        }

        AppUser user = authService.resolveUser(token);
        Card card = cardRepository.findById(req.cardId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        int qty = (req.quantity() != null && req.quantity() > 0) ? req.quantity() : 1;
        String condition = (req.conditionGrade() == null || req.conditionGrade().isBlank())
                ? "NM"
                : req.conditionGrade().trim().toUpperCase(Locale.ROOT);

        Optional<InventoryItem> existingOpt = inventoryItemRepository
                .findByOwnerAndCardAndConditionGrade(user, card, condition);

        if (existingOpt.isPresent()) {
            InventoryItem existing = existingOpt.get();
            existing.setQuantity(existing.getQuantity() + qty);
            inventoryItemRepository.save(existing);
        } else {
            BigDecimal price = card.getPriceEur() != null ? card.getPriceEur() : new BigDecimal("1.00");
            inventoryItemRepository.save(new InventoryItem(user, card, qty, condition, price));
        }

        return buildInventoryResponse(user);
    }

    @Transactional
    public InventoryResponse updateInventoryQty(Long itemId, UpdateInventoryQtyRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        InventoryItem item = inventoryItemRepository.findByIdAndOwner(itemId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta de inventario no encontrada"));

        if (req == null || req.quantity() == null || req.quantity() <= 0) {
            inventoryItemRepository.delete(item);
        } else {
            item.setQuantity(req.quantity());
            inventoryItemRepository.save(item);
        }

        return buildInventoryResponse(user);
    }

    @Transactional
    public InventoryResponse deleteInventoryItem(Long itemId, String token) {
        AppUser user = authService.resolveUser(token);
        InventoryItem item = inventoryItemRepository.findByIdAndOwner(itemId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta de inventario no encontrada"));

        inventoryItemRepository.delete(item);
        return buildInventoryResponse(user);
    }

    @Transactional
    public WishlistToggleResponse toggleWishlist(Long cardId, String token) {
        AppUser user = authService.resolveUser(token);
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        Optional<WishlistItem> existing = wishlistItemRepository.findByOwnerAndCard(user, card);
        boolean inWishlist;
        if (existing.isPresent()) {
            wishlistItemRepository.delete(existing.get());
            inWishlist = false;
        } else {
            wishlistItemRepository.save(new WishlistItem(user, card));
            inWishlist = true;
        }

        int wishlistCount = wishlistItemRepository.findByOwner(user).size();
        return new WishlistToggleResponse(inWishlist, wishlistCount);
    }

    @Transactional(readOnly = true)
    public List<Long> getWishlistCardIds(String token) {
        AppUser user = authService.resolveUser(token);
        return wishlistItemRepository.findByOwner(user).stream()
                .map(wi -> wi.getCard().getId())
                .toList();
    }

    private InventoryResponse buildInventoryResponse(AppUser user) {
        List<InventoryItem> entities = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        List<InventoryItemDto> itemDtos = new ArrayList<>();

        BigDecimal totalValue = BigDecimal.ZERO;
        int totalCards = 0;
        Set<Long> uniqueCardIds = new HashSet<>();
        String topCardName = "—";
        BigDecimal topCardValue = BigDecimal.ZERO;

        for (InventoryItem item : entities) {
            Card c = item.getCard();
            BigDecimal unitPrice = item.getUnitPrice() != null ? item.getUnitPrice() : BigDecimal.ZERO;
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;

            totalValue = totalValue.add(unitPrice.multiply(BigDecimal.valueOf(qty)));
            totalCards += qty;
            uniqueCardIds.add(c.getId());

            if (unitPrice.compareTo(topCardValue) > 0) {
                topCardValue = unitPrice;
                topCardName = c.getName();
            }

            itemDtos.add(new InventoryItemDto(
                    item.getId(),
                    c.getId(),
                    c.getName(),
                    c.getSetCode(),
                    c.getRarity(),
                    item.getConditionGrade(),
                    unitPrice.setScale(2, RoundingMode.HALF_UP),
                    qty,
                    c.getImageNormalUrl(),
                    c.getImageSmallUrl()
            ));
        }

        totalValue = totalValue.setScale(2, RoundingMode.HALF_UP);
        topCardValue = topCardValue.setScale(2, RoundingMode.HALF_UP);
        int wishlistCount = wishlistItemRepository.findByOwner(user).size();

        PortfolioKpisDto kpis = new PortfolioKpisDto(
                totalValue,
                totalCards,
                uniqueCardIds.size(),
                topCardName,
                topCardValue,
                wishlistCount
        );

        List<PortfolioSnapshot> snapshots = portfolioSnapshotRepository.findByOwnerOrderByRecordedAtAsc(user);
        List<PortfolioPointDto> history = new ArrayList<>();
        if (snapshots.isEmpty()) {
            history.add(new PortfolioPointDto("Hoy", totalValue));
        } else {
            for (int i = 0; i < snapshots.size(); i++) {
                PortfolioSnapshot snap = snapshots.get(i);
                boolean isLastToday = (i == snapshots.size() - 1)
                        && "Hoy".equalsIgnoreCase(snap.getLabel());
                BigDecimal pointValue = isLastToday
                        ? totalValue
                        : snap.getTotalValue().setScale(2, RoundingMode.HALF_UP);
                history.add(new PortfolioPointDto(snap.getLabel(), pointValue));
            }
            if (!"Hoy".equalsIgnoreCase(snapshots.get(snapshots.size() - 1).getLabel())) {
                history.add(new PortfolioPointDto("Hoy", totalValue));
            }
        }

        return new InventoryResponse(itemDtos, kpis, history);
    }
}
