package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.InventoryDtos.AddInventoryRequest;
import com.canjemtg.dto.InventoryDtos.AnalyticsBucketDto;
import com.canjemtg.dto.InventoryDtos.CsvImportRequest;
import com.canjemtg.dto.InventoryDtos.CsvImportResultDto;
import com.canjemtg.dto.InventoryDtos.InventoryItemDto;
import com.canjemtg.dto.InventoryDtos.InventoryResponse;
import com.canjemtg.dto.InventoryDtos.PortfolioAnalyticsDto;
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
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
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
public class InventoryService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal DEFAULT_PRICE = new BigDecimal("1.00");

    private final InventoryItemRepository inventoryItemRepository;
    private final WishlistItemRepository wishlistItemRepository;
    private final PortfolioSnapshotRepository portfolioSnapshotRepository;
    private final CardRepository cardRepository;
    private final AuthService authService;
    private final CardMapper cardMapper;
    private final ScryfallService scryfallService;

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

        if (req.quantity() != null && (req.quantity() <= 0 || req.quantity() > 999)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La cantidad debe estar entre 1 y 999");
        }
        int qty = req.quantity() != null ? req.quantity() : 1;
        String condition = (req.conditionGrade() == null || req.conditionGrade().isBlank())
                ? "NM"
                : req.conditionGrade().trim().toUpperCase(Locale.ROOT);

        BigDecimal acquisitionPrice = resolveAcquisitionPrice(req.unitPrice(), card);
        upsertInventoryItem(user, card, qty, condition, acquisitionPrice);

        return buildInventoryResponse(user);
    }

    @Transactional
    public InventoryResponse updateInventoryQty(Long itemId, UpdateInventoryQtyRequest req, String token) {
        AppUser user = authService.resolveUser(token);
        InventoryItem item = inventoryItemRepository.findByIdAndOwner(itemId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta de inventario no encontrada"));

        if (req == null || req.quantity() == null || req.quantity() <= 0) {
            inventoryItemRepository.delete(item);
        } else if (req.quantity() > 999) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La cantidad máxima permitida es 999");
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
    public InventoryResponse swapInventoryPrint(Long itemId, CardDto chosenPrint, String token) {
        if (chosenPrint == null || chosenPrint.name() == null || chosenPrint.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Edición de carta inválida");
        }
        AppUser user = authService.resolveUser(token);
        InventoryItem item = inventoryItemRepository.findByIdAndOwner(itemId, user)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta de inventario no encontrada"));

        CardDto importedDto = scryfallService.importCard(chosenPrint);
        Card newCard = cardRepository.findById(importedDto.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No se pudo importar la edición"));

        if (!item.getCard().getId().equals(newCard.getId())) {
            List<InventoryItem> allUserItems = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
            InventoryItem duplicate = allUserItems.stream()
                    .filter(existing -> !existing.getId().equals(item.getId())
                            && existing.getCard() != null
                            && existing.getCard().getId().equals(newCard.getId()))
                    .findFirst()
                    .orElse(null);
            if (duplicate != null) {
                duplicate.setQuantity(Math.min(999, duplicate.getQuantity() + item.getQuantity()));
                inventoryItemRepository.save(duplicate);
                inventoryItemRepository.delete(item);
            } else {
                item.setCard(newCard);
                inventoryItemRepository.save(item);
            }
        }
        return buildInventoryResponse(user);
    }

    @Transactional(readOnly = true)
    public String exportInventoryCsv(String token) {
        AppUser user = authService.resolveUser(token);
        List<InventoryItem> items = inventoryItemRepository.findByOwnerOrderByIdAsc(user);

        StringBuilder sb = new StringBuilder();
        sb.append("name,set_code,quantity,condition,unit_price\n");
        for (InventoryItem item : items) {
            Card card = item.getCard();
            String name = card.getName() != null ? card.getName() : "";
            String setCode = card.getSetCode() != null ? card.getSetCode() : "";
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            String condition = item.getConditionGrade() != null ? item.getConditionGrade() : "NM";
            BigDecimal unitPrice = item.getUnitPrice() != null
                    ? item.getUnitPrice().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            sb.append(escapeCsv(name)).append(',')
                    .append(escapeCsv(setCode)).append(',')
                    .append(qty).append(',')
                    .append(escapeCsv(condition)).append(',')
                    .append(unitPrice.toPlainString())
                    .append('\n');
        }
        return sb.toString();
    }

    @Transactional
    public CsvImportResultDto importInventoryCsv(CsvImportRequest req, String token) {
        if (req == null || req.csv() == null || req.csv().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El contenido CSV no puede estar vacío");
        }

        AppUser user = authService.resolveUser(token);
        String rawCsv = req.csv();
        if (rawCsv.startsWith("\uFEFF")) {
            rawCsv = rawCsv.substring(1);
        }

        int importedRows = 0;
        int skippedRows = 0;
        List<String> notFound = new ArrayList<>();

        String[] lines = rawCsv.split("\\r?\\n");
        boolean checkedHeader = false;

        for (String rawLine : lines) {
            if (rawLine == null || rawLine.trim().isEmpty()) {
                continue;
            }

            List<String> fields = parseCsvLine(rawLine);
            if (fields.isEmpty()) {
                continue;
            }

            String name = fields.get(0).trim();
            if (!checkedHeader) {
                checkedHeader = true;
                if (name.equalsIgnoreCase("name")) {
                    continue;
                }
            }

            if (name.isEmpty()) {
                skippedRows++;
                continue;
            }

            String setCode = fields.size() > 1 && !fields.get(1).trim().isEmpty()
                    ? fields.get(1).trim().toUpperCase(Locale.ROOT)
                    : null;

            int qty = 1;
            if (fields.size() > 2 && !fields.get(2).trim().isEmpty()) {
                try {
                    int parsed = Integer.parseInt(fields.get(2).trim());
                    qty = Math.max(1, Math.min(999, parsed));
                } catch (NumberFormatException ignored) {
                    qty = 1;
                }
            }

            String condition = normalizeCondition(fields.size() > 3 ? fields.get(3) : null);
            BigDecimal parsedPrice = parseOptionalPrice(fields.size() > 4 ? fields.get(4) : null);

            Optional<Card> cardOpt = resolveOrImportCard(name, setCode);
            if (cardOpt.isEmpty()) {
                notFound.add(name);
                skippedRows++;
                continue;
            }

            Card card = cardOpt.get();
            BigDecimal effectivePrice = resolveAcquisitionPrice(parsedPrice, card);
            upsertInventoryItem(user, card, qty, condition, effectivePrice);
            importedRows++;
        }

        return new CsvImportResultDto(buildInventoryResponse(user), importedRows, skippedRows, notFound);
    }

    @Transactional
    public WishlistToggleResponse toggleWishlist(Long cardId, String token) {
        AppUser user = authService.resolveUser(token);
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carta no encontrada"));

        Optional<WishlistItem> existing = wishlistItemRepository.findFirstByOwnerAndCardOrderByIdAsc(user, card);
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

    @Transactional(readOnly = true)
    public List<CardDto> getWishlistCards(String token) {
        AppUser user = authService.resolveUser(token);
        return wishlistItemRepository.findByOwner(user).stream()
                .map(wi -> cardMapper.toDto(wi.getCard()))
                .toList();
    }

    private void upsertInventoryItem(AppUser user, Card card, int addQty, String condition, BigDecimal newUnitPrice) {
        BigDecimal normalizedNewPrice = newUnitPrice.setScale(2, RoundingMode.HALF_UP);
        Optional<InventoryItem> existingOpt = inventoryItemRepository
                .findFirstByOwnerAndCardAndConditionGradeOrderByIdAsc(user, card, condition);

        if (existingOpt.isPresent()) {
            InventoryItem existing = existingOpt.get();
            int oldQty = existing.getQuantity() != null ? existing.getQuantity() : 0;
            BigDecimal oldUnitPrice = existing.getUnitPrice() != null ? existing.getUnitPrice() : normalizedNewPrice;
            int totalQty = Math.min(999, oldQty + addQty);

            BigDecimal weightedAvg = oldUnitPrice.multiply(BigDecimal.valueOf(oldQty))
                    .add(normalizedNewPrice.multiply(BigDecimal.valueOf(addQty)))
                    .divide(BigDecimal.valueOf(oldQty + addQty), 2, RoundingMode.HALF_UP);

            existing.setQuantity(totalQty);
            existing.setUnitPrice(weightedAvg);
            inventoryItemRepository.save(existing);
        } else {
            inventoryItemRepository.save(new InventoryItem(user, card, Math.min(999, addQty), condition, normalizedNewPrice));
        }
    }

    private BigDecimal resolveAcquisitionPrice(BigDecimal requestedPrice, Card card) {
        if (requestedPrice != null && requestedPrice.compareTo(BigDecimal.ZERO) > 0) {
            return requestedPrice.setScale(2, RoundingMode.HALF_UP);
        }
        if (card.getPriceEur() != null && card.getPriceEur().compareTo(BigDecimal.ZERO) > 0) {
            return card.getPriceEur().setScale(2, RoundingMode.HALF_UP);
        }
        return DEFAULT_PRICE;
    }

    private InventoryResponse buildInventoryResponse(AppUser user) {
        List<InventoryItem> entities = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        List<InventoryItemDto> itemDtos = new ArrayList<>();

        BigDecimal totalValue = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;
        int totalCards = 0;
        Set<Long> uniqueCardIds = new HashSet<>();
        String topCardName = "—";
        BigDecimal topCardValue = BigDecimal.ZERO;

        for (InventoryItem item : entities) {
            Card c = item.getCard();
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            BigDecimal qtyBd = BigDecimal.valueOf(qty);

            BigDecimal costPrice = item.getUnitPrice() != null
                    ? item.getUnitPrice()
                    : (c.getPriceEur() != null ? c.getPriceEur() : BigDecimal.ZERO);
            BigDecimal marketPrice = c.getPriceEur() != null ? c.getPriceEur() : costPrice;

            BigDecimal itemMarketTotal = marketPrice.multiply(qtyBd);
            BigDecimal itemCostTotal = costPrice.multiply(qtyBd);
            BigDecimal profitLoss = marketPrice.subtract(costPrice)
                    .multiply(qtyBd)
                    .setScale(2, RoundingMode.HALF_UP);
            double profitLossPct = computePct(marketPrice.subtract(costPrice), costPrice);

            totalValue = totalValue.add(itemMarketTotal);
            totalCost = totalCost.add(itemCostTotal);
            totalCards += qty;
            uniqueCardIds.add(c.getId());

            if (marketPrice.compareTo(topCardValue) > 0) {
                topCardValue = marketPrice;
                topCardName = c.getName();
            }

            List<String> colors = extractColors(c);

            itemDtos.add(new InventoryItemDto(
                    item.getId(),
                    c.getId(),
                    c.getName(),
                    c.getSetCode(),
                    c.getRarity(),
                    item.getConditionGrade(),
                    costPrice.setScale(2, RoundingMode.HALF_UP),
                    marketPrice.setScale(2, RoundingMode.HALF_UP),
                    profitLoss,
                    profitLossPct,
                    qty,
                    colors,
                    c.getImageNormalUrl(),
                    c.getImageSmallUrl()
            ));
        }

        totalValue = totalValue.setScale(2, RoundingMode.HALF_UP);
        totalCost = totalCost.setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalProfitLoss = totalValue.subtract(totalCost).setScale(2, RoundingMode.HALF_UP);
        double totalProfitLossPct = computePct(totalProfitLoss, totalCost);
        topCardValue = topCardValue.setScale(2, RoundingMode.HALF_UP);
        int wishlistCount = wishlistItemRepository.findByOwner(user).size();

        PortfolioKpisDto kpis = new PortfolioKpisDto(
                totalValue,
                totalCost,
                totalProfitLoss,
                totalProfitLossPct,
                totalCards,
                uniqueCardIds.size(),
                topCardName,
                topCardValue,
                wishlistCount
        );

        PortfolioAnalyticsDto analytics = buildAnalytics(entities, totalValue);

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

        return new InventoryResponse(itemDtos, kpis, analytics, history);
    }

    private PortfolioAnalyticsDto buildAnalytics(List<InventoryItem> entities, BigDecimal totalPortfolioValue) {
        Map<String, BucketAccumulator> colorMap = new HashMap<>();
        Map<String, BucketAccumulator> rarityMap = new HashMap<>();
        Map<String, BucketAccumulator> setMap = new HashMap<>();

        for (InventoryItem item : entities) {
            Card c = item.getCard();
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            if (qty <= 0) {
                continue;
            }
            BigDecimal fallbackCost = item.getUnitPrice() != null ? item.getUnitPrice() : BigDecimal.ZERO;
            BigDecimal marketPrice = c.getPriceEur() != null ? c.getPriceEur() : fallbackCost;
            BigDecimal lineValue = marketPrice.multiply(BigDecimal.valueOf(qty));

            List<String> colors = extractColors(c);
            BigDecimal colorValueShare = lineValue.divide(BigDecimal.valueOf(colors.size()), 4, RoundingMode.HALF_UP);
            for (String color : colors) {
                colorMap.computeIfAbsent(color, k -> new BucketAccumulator()).add(qty, colorValueShare);
            }

            String rarity = (c.getRarity() != null && !c.getRarity().isBlank()) ? c.getRarity().trim() : "Rara";
            rarityMap.computeIfAbsent(rarity, k -> new BucketAccumulator()).add(qty, lineValue);

            String setCode = (c.getSetCode() != null && !c.getSetCode().isBlank())
                    ? c.getSetCode().trim().toUpperCase(Locale.ROOT)
                    : "MTG";
            setMap.computeIfAbsent(setCode, k -> new BucketAccumulator()).add(qty, lineValue);
        }

        List<AnalyticsBucketDto> byColor = toSortedBuckets(colorMap, totalPortfolioValue, Integer.MAX_VALUE);
        List<AnalyticsBucketDto> byRarity = toSortedBuckets(rarityMap, totalPortfolioValue, Integer.MAX_VALUE);
        List<AnalyticsBucketDto> bySet = toSortedBuckets(setMap, totalPortfolioValue, 5);

        return new PortfolioAnalyticsDto(byColor, byRarity, bySet);
    }

    private List<AnalyticsBucketDto> toSortedBuckets(
            Map<String, BucketAccumulator> map,
            BigDecimal totalPortfolioValue,
            int maxSize) {
        return map.entrySet().stream()
                .map(entry -> {
                    BigDecimal val = entry.getValue().value.setScale(2, RoundingMode.HALF_UP);
                    double pct = computePct(val, totalPortfolioValue);
                    return new AnalyticsBucketDto(entry.getKey(), entry.getValue().count, val, pct);
                })
                .sorted(Comparator.comparing(AnalyticsBucketDto::totalValue, Comparator.reverseOrder())
                        .thenComparing(AnalyticsBucketDto::label))
                .limit(maxSize)
                .toList();
    }

    private List<String> extractColors(Card card) {
        List<String> symbols = CardMapper.splitCsv(card.getManaCost());
        Set<String> found = new LinkedHashSet<>();
        for (String sym : symbols) {
            String upper = sym.toUpperCase(Locale.ROOT);
            for (int i = 0; i < upper.length(); i++) {
                char ch = upper.charAt(i);
                if (ch == 'W' || ch == 'U' || ch == 'B' || ch == 'R' || ch == 'G') {
                    found.add(String.valueOf(ch));
                }
            }
        }
        if (found.isEmpty()) {
            return List.of("C");
        }
        return List.copyOf(found);
    }

    private double computePct(BigDecimal numerator, BigDecimal denominator) {
        if (denominator == null || denominator.compareTo(BigDecimal.ZERO) <= 0) {
            return 0.0;
        }
        return numerator.multiply(HUNDRED)
                .divide(denominator, 1, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private Optional<Card> resolveOrImportCard(String cardName, String optSet) {
        Optional<Card> local = (optSet != null)
                ? cardRepository.findFirstByNameIgnoreCaseAndSetCodeIgnoreCase(cardName, optSet)
                        .or(() -> cardRepository.findFirstByNameIgnoreCase(cardName))
                : cardRepository.findFirstByNameIgnoreCase(cardName);
        if (local.isPresent()) {
            return local;
        }

        try {
            String exactQuery = "!\"" + cardName + "\"" + (optSet != null ? " e:" + optSet : "");
            List<CardDto> matches = scryfallService.searchLive(exactQuery);
            if (matches.isEmpty()) {
                matches = scryfallService.searchLive(cardName);
            }
            if (!matches.isEmpty()) {
                CardDto imported = scryfallService.importCard(matches.get(0));
                if (imported != null && imported.id() != null) {
                    return cardRepository.findById(imported.id());
                }
            }
        } catch (ResponseStatusException ignored) {
            // Scryfall unavailable or rejected: treat card as not found
        }
        return Optional.empty();
    }

    private String normalizeCondition(String raw) {
        if (raw == null || raw.isBlank()) {
            return "NM";
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "NM", "M", "MINT", "NEAR MINT" -> "NM";
            case "EX", "EXCELLENT", "LP", "LIGHTLY PLAYED", "SP" -> "EX";
            case "GD", "GOOD", "MP", "PL", "PLAYED", "HP", "POOR" -> "GD";
            default -> "NM";
        };
    }

    private BigDecimal parseOptionalPrice(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String cleaned = raw.trim()
                .replace("€", "")
                .replace("$", "")
                .replace(" ", "")
                .replace(',', '.');
        try {
            BigDecimal parsed = new BigDecimal(cleaned);
            return parsed.compareTo(BigDecimal.ZERO) > 0 ? parsed : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private String escapeCsv(String value) {
        if (value == null) {
            return "";
        }
        String safe = value;
        if (!safe.isEmpty()) {
            char first = safe.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@') {
                safe = "'" + safe;
            }
        }
        boolean needsQuotes = safe.indexOf(',') >= 0
                || safe.indexOf('"') >= 0
                || safe.indexOf('\n') >= 0
                || safe.indexOf('\r') >= 0;
        if (!needsQuotes) {
            return safe;
        }
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    private List<String> parseCsvLine(String line) {
        List<String> fields = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;
        int len = line.length();

        for (int i = 0; i < len; i++) {
            char ch = line.charAt(i);
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < len && line.charAt(i + 1) == '"') {
                        current.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    current.append(ch);
                }
            } else {
                if (ch == '"') {
                    inQuotes = true;
                } else if (ch == ',') {
                    fields.add(current.toString());
                    current.setLength(0);
                } else {
                    current.append(ch);
                }
            }
        }
        fields.add(current.toString());
        return fields;
    }

    private static final class BucketAccumulator {
        int count = 0;
        BigDecimal value = BigDecimal.ZERO;

        void add(int qty, BigDecimal amount) {
            this.count += qty;
            this.value = this.value.add(amount);
        }
    }
}
