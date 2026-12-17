package com.canjemtg.service;

import com.canjemtg.dto.CartOrderDtos.AddCartItemRequest;
import com.canjemtg.dto.CartOrderDtos.CartItemDto;
import com.canjemtg.dto.CartOrderDtos.CartSummaryDto;
import com.canjemtg.dto.CartOrderDtos.CheckoutResponse;
import com.canjemtg.dto.CartOrderDtos.MissingDeckCardsResultDto;
import com.canjemtg.dto.CartOrderDtos.OrderDto;
import com.canjemtg.dto.CartOrderDtos.OrderItemDto;
import com.canjemtg.dto.CartOrderDtos.UpdateCartItemRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.CartItem;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.DeckCard;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.MarketOrder;
import com.canjemtg.entity.OrderItem;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.CartItemRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.MarketOrderRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CartOrderService {

    private static final BigDecimal SHIPPING_PER_SELLER = new BigDecimal("2.50");
    private static final String OPTIMIZED_SELLER = "MadridSingles";

    private final CartItemRepository cartItemRepository;
    private final MarketOrderRepository marketOrderRepository;
    private final CardRepository cardRepository;
    private final DeckRepository deckRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final AuthService authService;

    @Transactional(readOnly = true)
    public CartSummaryDto getCart(String token) {
        AppUser user = authService.resolveUser(token);
        return buildCartSummary(cartItemRepository.findByOwnerOrderByIdAsc(user));
    }

    @Transactional
    public CartSummaryDto clearCart(String token) {
        AppUser user = authService.resolveUser(token);
        List<CartItem> items = cartItemRepository.findByOwnerOrderByIdAsc(user);
        if (!items.isEmpty()) {
            cartItemRepository.deleteAll(items);
        }
        return buildCartSummary(List.of());
    }

    @Transactional
    public CartSummaryDto addToCart(AddCartItemRequest req, String token) {
        if (req == null || req.cardId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes indicar una carta válida");
        }

        int qty = req.quantity() != null ? req.quantity() : 1;
        if (qty <= 0 || qty > 99) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La cantidad debe estar entre 1 y 99");
        }

        AppUser user = authService.resolveUser(token);
        Card card = cardRepository.findById(req.cardId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        String seller = (req.seller() == null || req.seller().isBlank())
                ? (card.getSeller() != null ? card.getSeller() : OPTIMIZED_SELLER)
                : req.seller().trim();

        BigDecimal basePrice = safeCardPrice(card);
        BigDecimal unitPrice;
        String defaultCondition;
        String requestedCondition = (req.conditionGrade() == null || req.conditionGrade().isBlank())
                ? ""
                : req.conditionGrade().trim().toUpperCase(Locale.ROOT);

        if ("DeckLabES".equalsIgnoreCase(seller)) {
            seller = "DeckLabES";
            unitPrice = basePrice.multiply(new BigDecimal("1.04")).setScale(2, RoundingMode.HALF_UP);
            defaultCondition = "NM";
        } else if ("NorteCards".equalsIgnoreCase(seller)) {
            seller = "NorteCards";
            defaultCondition = "EX";
            if (requestedCondition.isEmpty() || "EX".equals(requestedCondition)) {
                unitPrice = basePrice.multiply(new BigDecimal("0.96")).setScale(2, RoundingMode.HALF_UP);
                if (unitPrice.compareTo(new BigDecimal("0.10")) < 0) {
                    unitPrice = new BigDecimal("0.10");
                }
            } else {
                unitPrice = basePrice;
            }
        } else {
            unitPrice = basePrice;
            defaultCondition = card.getConditionGrade() != null ? card.getConditionGrade() : "NM";
        }

        String condition = requestedCondition.isEmpty() ? defaultCondition : requestedCondition;

        mergeCartItem(user, card, seller, condition, unitPrice, qty);
        return buildCartSummary(cartItemRepository.findByOwnerOrderByIdAsc(user));
    }

    @Transactional
    public CartSummaryDto updateCartItem(Long itemId, UpdateCartItemRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        CartItem item = cartItemRepository.findByIdAndOwner(itemId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Artículo del carrito no encontrado"));

        int delta = (req != null && req.delta() != null) ? req.delta() : 0;
        int newQty = item.getQuantity() + delta;
        if (newQty <= 0) {
            cartItemRepository.delete(item);
        } else if (newQty > 99) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La cantidad máxima por artículo es 99");
        } else {
            item.setQuantity(newQty);
            cartItemRepository.save(item);
        }

        return buildCartSummary(cartItemRepository.findByOwnerOrderByIdAsc(user));
    }

    @Transactional
    public CartSummaryDto optimizeCartSellers(String token) {
        AppUser user = authService.resolveUser(token);
        List<CartItem> existing = cartItemRepository.findByOwnerOrderByIdAsc(user);
        if (existing.isEmpty()) {
            return buildCartSummary(existing);
        }

        Map<Long, CartItem> consolidated = new LinkedHashMap<>();
        for (CartItem item : existing) {
            Card card = item.getCard();
            CartItem merged = consolidated.get(card.getId());
            if (merged == null) {
                consolidated.put(
                        card.getId(),
                        new CartItem(
                                user,
                                card,
                                OPTIMIZED_SELLER,
                                "NM",
                                safeCardPrice(card),
                                Math.min(99, item.getQuantity())
                        ));
            } else {
                merged.setQuantity(Math.min(99, merged.getQuantity() + item.getQuantity()));
            }
        }

        cartItemRepository.deleteByOwner(user);
        cartItemRepository.flush();
        List<CartItem> saved = cartItemRepository.saveAll(consolidated.values());
        return buildCartSummary(saved);
    }

    @Transactional
    public MissingDeckCardsResultDto addMissingFromDeck(Long deckId, String token) {
        AppUser user = authService.resolveUser(token);
        Deck deck = deckRepository.findByIdAndOwner(deckId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mazo no encontrado"));

        Map<Long, Integer> ownedByCard = new HashMap<>();
        Map<String, Integer> ownedByName = new HashMap<>();
        for (InventoryItem inv : inventoryItemRepository.findByOwnerOrderByIdAsc(user)) {
            if (inv.getCard() == null || inv.getQuantity() == null) continue;
            ownedByCard.merge(inv.getCard().getId(), inv.getQuantity(), Integer::sum);
            if (inv.getCard().getName() != null) {
                ownedByName.merge(inv.getCard().getName().trim().toLowerCase(Locale.ROOT), inv.getQuantity(), Integer::sum);
            }
        }

        int addedCopies = 0;
        for (DeckCard dc : deck.getCards()) {
            Card card = dc.getCard();
            if (card == null || dc.getQuantity() == null || dc.getQuantity() <= 0) continue;
            String nameKey = card.getName() != null ? card.getName().trim().toLowerCase(Locale.ROOT) : "";
            int owned = Math.max(
                    ownedByCard.getOrDefault(card.getId(), 0),
                    nameKey.isEmpty() ? 0 : ownedByName.getOrDefault(nameKey, 0));
            int needed = dc.getQuantity();
            int used = Math.min(owned, needed);
            int missing = Math.max(0, needed - used);
            if (used > 0) {
                ownedByCard.put(card.getId(), Math.max(0, ownedByCard.getOrDefault(card.getId(), 0) - used));
                if (!nameKey.isEmpty()) {
                    ownedByName.put(nameKey, Math.max(0, ownedByName.getOrDefault(nameKey, 0) - used));
                }
            }
            if (missing > 0) {
                int toAdd = Math.min(99, missing);
                String seller = card.getSeller() != null ? card.getSeller() : OPTIMIZED_SELLER;
                String cond = card.getConditionGrade() != null ? card.getConditionGrade() : "NM";
                mergeCartItem(user, card, seller, cond, safeCardPrice(card), toAdd);
                addedCopies += toAdd;
            }
        }

        CartSummaryDto summary = buildCartSummary(cartItemRepository.findByOwnerOrderByIdAsc(user));
        return new MissingDeckCardsResultDto(addedCopies, summary);
    }

    @Transactional
    public CheckoutResponse checkout(String token) {
        AppUser user = authService.resolveUser(token);
        List<CartItem> items = cartItemRepository.findByOwnerOrderByIdAsc(user);
        if (items.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El carrito está vacío");
        }

        CartSummaryDto summary = buildCartSummary(items);

        MarketOrder order = new MarketOrder();
        order.setBuyer(user);
        order.setSubtotal(summary.subtotal());
        order.setShippingCost(summary.shippingCost());
        order.setTotal(summary.total());
        order.setPackageCount(summary.packageCount());
        order.setStatus("COMPLETADO");

        for (CartItem ci : items) {
            order.addItem(new OrderItem(
                    order,
                    ci.getCard(),
                    ci.getSeller(),
                    ci.getConditionGrade(),
                    ci.getQuantity(),
                    ci.getUnitPrice()
            ));

            Optional<InventoryItem> invOpt = inventoryItemRepository
                    .findFirstByOwnerAndCardAndConditionGradeOrderByIdAsc(user, ci.getCard(), ci.getConditionGrade());
            if (invOpt.isPresent()) {
                InventoryItem inv = invOpt.get();
                int oldQty = inv.getQuantity() != null ? Math.max(0, inv.getQuantity()) : 0;
                int addQty = ci.getQuantity() != null ? Math.max(0, ci.getQuantity()) : 0;
                BigDecimal buyPrice = ci.getUnitPrice() != null ? ci.getUnitPrice() : safeCardPrice(ci.getCard());
                BigDecimal oldUnitPrice = inv.getUnitPrice() != null ? inv.getUnitPrice() : buyPrice;
                if (oldQty + addQty > 0) {
                    BigDecimal weightedAvg = oldUnitPrice.multiply(BigDecimal.valueOf(oldQty))
                            .add(buyPrice.multiply(BigDecimal.valueOf(addQty)))
                            .divide(BigDecimal.valueOf(oldQty + addQty), 2, RoundingMode.HALF_UP);
                    inv.setUnitPrice(weightedAvg);
                }
                inv.setQuantity(Math.min(999, oldQty + addQty));
                inventoryItemRepository.save(inv);
            } else {
                inventoryItemRepository.save(new InventoryItem(
                        user,
                        ci.getCard(),
                        Math.min(999, ci.getQuantity()),
                        ci.getConditionGrade(),
                        ci.getUnitPrice()
                ));
            }
        }

        MarketOrder savedOrder = marketOrderRepository.save(order);
        cartItemRepository.deleteByOwner(user);

        return new CheckoutResponse(
                savedOrder.getId(),
                "Pedido #" + savedOrder.getId() + " completado y añadido a tu inventario",
                buildCartSummary(List.of())
        );
    }

    @Transactional(readOnly = true)
    public List<OrderDto> listOrders(String token) {
        AppUser user = authService.resolveUser(token);
        return marketOrderRepository.findByBuyerOrderByCreatedAtDesc(user).stream()
                .map(order -> new OrderDto(
                        order.getId(),
                        order.getSubtotal(),
                        order.getShippingCost(),
                        order.getTotal(),
                        order.getPackageCount(),
                        order.getStatus(),
                        order.getCreatedAt(),
                        order.getItems().stream()
                                .map(oi -> new OrderItemDto(
                                        oi.getCard().getName(),
                                        oi.getCard().getSetCode(),
                                        oi.getSeller(),
                                        oi.getConditionGrade(),
                                        oi.getQuantity(),
                                        oi.getUnitPrice()
                                ))
                                .toList()
                ))
                .toList();
    }

    private BigDecimal safeCardPrice(Card card) {
        return (card != null && card.getPriceEur() != null ? card.getPriceEur() : BigDecimal.ONE)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private void mergeCartItem(
            AppUser user,
            Card card,
            String seller,
            String conditionGrade,
            BigDecimal unitPrice,
            int quantity) {
        Optional<CartItem> existing = cartItemRepository
                .findFirstByOwnerAndCardAndSellerAndConditionGradeOrderByIdAsc(user, card, seller, conditionGrade);
        if (existing.isPresent()) {
            CartItem item = existing.get();
            item.setQuantity(Math.min(99, item.getQuantity() + quantity));
            cartItemRepository.save(item);
        } else {
            cartItemRepository.save(new CartItem(user, card, seller, conditionGrade, unitPrice, Math.min(99, quantity)));
        }
    }

    private CartSummaryDto buildCartSummary(List<CartItem> items) {
        BigDecimal subtotal = BigDecimal.ZERO;
        Set<String> sellers = new HashSet<>();
        int totalUnits = 0;

        List<CartItemDto> itemDtos = items.stream()
                .map(ci -> new CartItemDto(
                        ci.getId(),
                        ci.getCard().getId(),
                        ci.getCard().getName(),
                        ci.getCard().getSetCode(),
                        ci.getSeller(),
                        ci.getConditionGrade(),
                        ci.getUnitPrice().setScale(2, RoundingMode.HALF_UP),
                        ci.getQuantity()
                ))
                .toList();

        for (CartItem ci : items) {
            subtotal = subtotal.add(ci.getUnitPrice().multiply(BigDecimal.valueOf(ci.getQuantity())));
            sellers.add(ci.getSeller());
            totalUnits += ci.getQuantity();
        }

        int sellerCount = sellers.size();
        BigDecimal shippingCost = SHIPPING_PER_SELLER
                .multiply(BigDecimal.valueOf(sellerCount))
                .setScale(2, RoundingMode.HALF_UP);
        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = subtotal.add(shippingCost).setScale(2, RoundingMode.HALF_UP);

        return new CartSummaryDto(
                itemDtos,
                subtotal,
                shippingCost,
                total,
                sellerCount,
                sellerCount,
                totalUnits
        );
    }
}
