package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.SyncStatusDto;
import com.canjemtg.entity.SyncStatus;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.SyncStatusRepository;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class ScryfallBulkSyncService {

    private static final Logger log = LoggerFactory.getLogger(ScryfallBulkSyncService.class);

    private static final long STATUS_ID = 1L;
    private static final String BULK_TYPE = "oracle_cards";
    private static final int BATCH_SIZE = 500;
    private static final Pattern MANA_SYMBOL_PATTERN = Pattern.compile("\\{([^}]+)\\}");
    private static final Set<String> SKIPPED_LAYOUTS = Set.of(
            "token", "double_faced_token", "emblem", "art_series", "memorabilia");

    private static final String SQL_UPDATE =
            "UPDATE cards SET scryfall_id = ?, price_eur = ?, trend7d = ?, oracle_text = ?, formats = ?, image_normal_url = ?, image_small_url = ? WHERE id = ?";

    private static final String SQL_INSERT =
            "INSERT INTO cards (scryfall_id, slug, name, set_code, rarity, cmc, mana_cost, type_line, formats, oracle_text, image_normal_url, image_small_url, price_eur, trend7d, foil, condition_grade, seller, tags) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NM', 'MadridSingles', '')";

    private final SyncStatusRepository syncStatusRepository;
    private final CardRepository cardRepository;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    @Value("${app.scryfall.base-url:https://api.scryfall.com}")
    private String baseUrl;

    @Value("${app.scryfall.user-agent:CanjeMTG/1.0 (https://github.com/Guelmidev/proyectMagic)}")
    private String userAgent;

    @Value("${app.scryfall.bulk.auto-sync:true}")
    private boolean autoSync;

    private final AtomicBoolean syncing = new AtomicBoolean(false);
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "scryfall-bulk-sync");
        thread.setDaemon(true);
        return thread;
    });

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        if (!autoSync) {
            return;
        }
        SyncStatus existing = syncStatusRepository.findById(STATUS_ID).orElse(null);
        if (existing == null
                || existing.getLastSyncedAt() == null
                || existing.getLastSyncedAt().isBefore(LocalDateTime.now().minusHours(24))) {
            triggerSyncAsync(false);
        }
    }

    public SyncStatusDto getStatus() {
        int liveCount = (int) cardRepository.count();
        return syncStatusRepository.findById(STATUS_ID)
                .map(s -> new SyncStatusDto(
                        s.getBulkType() != null ? s.getBulkType() : BULK_TYPE,
                        s.getStatus() != null ? s.getStatus() : "IDLE",
                        s.getScryfallUpdatedAt(),
                        s.getLastSyncedAt(),
                        s.getProcessedCards() != null ? s.getProcessedCards() : 0,
                        liveCount,
                        s.getLastError()))
                .orElseGet(() -> new SyncStatusDto(BULK_TYPE, "IDLE", null, null, 0, liveCount, null));
    }

    public SyncStatusDto triggerSyncAsync(boolean force) {
        if (!syncing.compareAndSet(false, true)) {
            return getStatus();
        }

        SyncStatus current = syncStatusRepository.findById(STATUS_ID)
                .orElseGet(() -> SyncStatus.builder()
                        .id(STATUS_ID)
                        .bulkType(BULK_TYPE)
                        .build());

        String previousUpdatedAt = current.getScryfallUpdatedAt();
        current.setBulkType(BULK_TYPE);
        current.setStatus("SYNCING");
        current.setProcessedCards(0);
        current.setTotalCardsInDb((int) cardRepository.count());
        current.setLastError(null);
        syncStatusRepository.save(current);

        executor.submit(() -> runSyncTask(force, previousUpdatedAt));
        return toDto(current);
    }

    private void runSyncTask(boolean force, String previousUpdatedAt) {
        try {
            HttpClient httpClient = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(10))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();

            String normalizedBase = baseUrl.endsWith("/")
                    ? baseUrl.substring(0, baseUrl.length() - 1)
                    : baseUrl;

            HttpRequest metaRequest = HttpRequest.newBuilder()
                    .uri(URI.create(normalizedBase + "/bulk-data/oracle-cards"))
                    .timeout(Duration.ofSeconds(20))
                    .header("User-Agent", userAgent)
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> metaResponse = httpClient.send(metaRequest, HttpResponse.BodyHandlers.ofString());
            if (metaResponse.statusCode() < 200 || metaResponse.statusCode() >= 300) {
                throw new IOException("Scryfall bulk metadata returned HTTP " + metaResponse.statusCode());
            }

            JsonNode metaNode = objectMapper.readTree(metaResponse.body());
            String updatedAt = textOrNull(metaNode.path("updated_at"));
            String downloadUri = textOrNull(metaNode.path("download_uri"));
            if (downloadUri == null) {
                throw new IOException("Scryfall bulk metadata missing download_uri");
            }

            if (!force && updatedAt != null && updatedAt.equals(previousUpdatedAt) && cardRepository.count() > 100) {
                SyncStatus upToDate = loadOrCreateStatus();
                upToDate.setStatus("COMPLETED");
                upToDate.setScryfallUpdatedAt(updatedAt);
                upToDate.setLastSyncedAt(LocalDateTime.now());
                upToDate.setTotalCardsInDb((int) cardRepository.count());
                upToDate.setLastError(null);
                syncStatusRepository.save(upToDate);
                log.info("Scryfall oracle_cards already up to date ({}), skipping download", updatedAt);
                return;
            }

            HttpRequest downloadRequest = HttpRequest.newBuilder()
                    .uri(URI.create(downloadUri))
                    .timeout(Duration.ofMinutes(5))
                    .header("User-Agent", userAgent)
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<InputStream> downloadResponse = httpClient.send(
                    downloadRequest, HttpResponse.BodyHandlers.ofInputStream());

            if (downloadResponse.statusCode() < 200 || downloadResponse.statusCode() >= 300) {
                try (InputStream ignored = downloadResponse.body()) {
                    throw new IOException("Scryfall bulk download returned HTTP " + downloadResponse.statusCode());
                }
            }

            int processed;
            try (InputStream stream = downloadResponse.body()) {
                processed = importFromStream(stream);
            }

            SyncStatus completed = loadOrCreateStatus();
            completed.setStatus("COMPLETED");
            completed.setScryfallUpdatedAt(updatedAt);
            completed.setLastSyncedAt(LocalDateTime.now());
            completed.setProcessedCards(processed);
            completed.setTotalCardsInDb((int) cardRepository.count());
            completed.setLastError(null);
            syncStatusRepository.save(completed);
            log.info("Scryfall oracle_cards sync completed: {} cards processed", processed);
        } catch (Exception ex) {
            log.warn("Scryfall oracle_cards sync failed: {}", ex.getMessage());
            SyncStatus errored = loadOrCreateStatus();
            errored.setStatus("ERROR");
            errored.setTotalCardsInDb((int) cardRepository.count());
            String msg = ex.getMessage() != null && !ex.getMessage().isBlank()
                    ? ex.getMessage()
                    : ex.getClass().getSimpleName();
            errored.setLastError(truncate(msg, 500));
            syncStatusRepository.save(errored);
        } finally {
            syncing.set(false);
        }
    }

    public int importFromStream(InputStream jsonStream) throws IOException {
        Map<String, Long> byScryfallId = new HashMap<>();
        Map<String, Long> byNameAndSet = new HashMap<>();
        Set<String> existingSlugs = new HashSet<>();
        Map<Long, BigDecimal> existingPrices = new HashMap<>();
        Map<Long, Double> existingTrends = new HashMap<>();

        jdbcTemplate.query(
                "SELECT id, scryfall_id, LOWER(name), LOWER(set_code), slug, price_eur, trend7d FROM cards",
                rs -> {
                    long id = rs.getLong(1);
                    String scryfallId = rs.getString(2);
                    String lowerName = rs.getString(3);
                    String lowerSet = rs.getString(4);
                    String slug = rs.getString(5);
                    BigDecimal oldPrice = rs.getBigDecimal(6);
                    double oldTrend = rs.getDouble(7);

                    if (scryfallId != null && !scryfallId.isBlank()) {
                        byScryfallId.put(scryfallId, id);
                    }
                    if (lowerName != null && lowerSet != null) {
                        byNameAndSet.put(lowerName + "|" + lowerSet, id);
                    }
                    if (slug != null && !slug.isBlank()) {
                        existingSlugs.add(slug);
                    }
                    if (oldPrice != null) {
                        existingPrices.put(id, oldPrice);
                    }
                    existingTrends.put(id, oldTrend);
                });

        List<Object[]> insertBatch = new ArrayList<>(BATCH_SIZE);
        List<Object[]> updateBatch = new ArrayList<>(BATCH_SIZE);
        int processed = 0;

        tools.jackson.databind.ObjectReader treeReader = objectMapper.reader()
                .without(tools.jackson.databind.DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

        try (JsonParser parser = objectMapper.createParser(jsonStream)) {
            JsonToken firstToken = parser.nextToken();
            if (firstToken != JsonToken.START_ARRAY) {
                return 0;
            }

            while (parser.nextToken() == JsonToken.START_OBJECT) {
                JsonNode node = treeReader.readTree(parser);
                if (node == null || !node.isObject()) {
                    continue;
                }

                String layout = textOrNull(node.path("layout"));
                if (layout != null && SKIPPED_LAYOUTS.contains(layout.toLowerCase(Locale.ROOT))) {
                    continue;
                }

                String name = textOrNull(node.path("name"));
                if (name == null) {
                    continue;
                }

                JsonNode imageUris = resolveImageUris(node);
                String imageNormalUrl = imageUris != null ? textOrNull(imageUris.path("normal")) : null;
                if (imageNormalUrl == null) {
                    continue;
                }
                String imageSmallUrl = textOrNull(imageUris.path("small"));
                if (imageSmallUrl == null) {
                    imageSmallUrl = imageNormalUrl;
                }

                String scryfallId = textOrNull(node.path("id"));
                String rawSet = textOrNull(node.path("set"));
                String setCode = rawSet != null ? rawSet.toUpperCase(Locale.ROOT) : "MTG";
                String rarity = mapRarityToSpanish(textOrNull(node.path("rarity")));
                double cmc = node.path("cmc").asDouble(0.0);

                String manaCostRaw = resolveManaCostRaw(node);
                String manaCost = joinManaSymbols(manaCostRaw);

                String typeLine = resolveTypeLine(node);
                String formats = extractLegalFormats(node.path("legalities"));
                String oracleText = truncate(resolveOracleText(node), 1950);
                BigDecimal priceEur = parsePrice(node.path("prices"));
                boolean foil = false;

                String nameSetKey = name.toLowerCase(Locale.ROOT) + "|" + setCode.toLowerCase(Locale.ROOT);
                Long existingId = null;
                if (scryfallId != null) {
                    existingId = byScryfallId.get(scryfallId);
                }
                if (existingId == null) {
                    existingId = byNameAndSet.get(nameSetKey);
                }

                if (existingId != null) {
                    if (existingId > 0L) {
                        double nextTrend = computeDailyTrend(
                                existingPrices.get(existingId),
                                priceEur,
                                existingTrends.getOrDefault(existingId, 0.0));
                        updateBatch.add(new Object[] {
                                scryfallId,
                                priceEur,
                                nextTrend,
                                oracleText,
                                formats,
                                imageNormalUrl,
                                imageSmallUrl,
                                existingId
                        });
                        if (scryfallId != null) {
                            byScryfallId.put(scryfallId, existingId);
                        }
                        processed++;
                    }
                } else {
                    String slug = generateUniqueSlug(scryfallId, name, setCode, existingSlugs);
                    existingSlugs.add(slug);
                    if (scryfallId != null) {
                        byScryfallId.put(scryfallId, -1L);
                    }
                    byNameAndSet.put(nameSetKey, -1L);

                    double initialTrend = computeBaselineTrend(slug);
                    insertBatch.add(new Object[] {
                            scryfallId,
                            slug,
                            name,
                            setCode,
                            rarity,
                            cmc,
                            manaCost,
                            typeLine,
                            formats,
                            oracleText,
                            imageNormalUrl,
                            imageSmallUrl,
                            priceEur,
                            initialTrend,
                            foil
                    });
                    processed++;
                }

                if (insertBatch.size() + updateBatch.size() >= BATCH_SIZE) {
                    flushBatches(insertBatch, updateBatch, processed);
                }
            }
        }

        if (!insertBatch.isEmpty() || !updateBatch.isEmpty()) {
            flushBatches(insertBatch, updateBatch, processed);
        }

        return processed;
    }

    private void flushBatches(List<Object[]> insertBatch, List<Object[]> updateBatch, int processed) {
        if (!insertBatch.isEmpty()) {
            jdbcTemplate.batchUpdate(SQL_INSERT, insertBatch);
            insertBatch.clear();
        }
        if (!updateBatch.isEmpty()) {
            jdbcTemplate.batchUpdate(SQL_UPDATE, updateBatch);
            updateBatch.clear();
        }
        updateProcessedCounter(processed);
    }

    private void updateProcessedCounter(int processed) {
        syncStatusRepository.findById(STATUS_ID).ifPresent(status -> {
            status.setProcessedCards(processed);
            syncStatusRepository.save(status);
        });
    }

    private SyncStatus loadOrCreateStatus() {
        return syncStatusRepository.findById(STATUS_ID)
                .orElseGet(() -> SyncStatus.builder()
                        .id(STATUS_ID)
                        .bulkType(BULK_TYPE)
                        .build());
    }

    private SyncStatusDto toDto(SyncStatus status) {
        return new SyncStatusDto(
                status.getBulkType() != null ? status.getBulkType() : BULK_TYPE,
                status.getStatus() != null ? status.getStatus() : "IDLE",
                status.getScryfallUpdatedAt(),
                status.getLastSyncedAt(),
                status.getProcessedCards() != null ? status.getProcessedCards() : 0,
                status.getTotalCardsInDb() != null ? status.getTotalCardsInDb() : 0,
                status.getLastError());
    }

    private double computeDailyTrend(BigDecimal oldPrice, BigDecimal newPrice, double fallbackTrend) {
        if (oldPrice == null || newPrice == null || oldPrice.compareTo(BigDecimal.ZERO) <= 0) {
            return fallbackTrend;
        }
        if (oldPrice.compareTo(newPrice) == 0) {
            return fallbackTrend;
        }
        double pct = newPrice.subtract(oldPrice)
                .doubleValue() / oldPrice.doubleValue() * 100.0;
        double clamped = Math.max(-99.9, Math.min(99.9, pct));
        return Math.round(clamped * 10.0) / 10.0;
    }

    private double computeBaselineTrend(String seed) {
        int h = Math.floorMod(seed != null ? seed.hashCode() : 17, 111) - 50; // -50 .. +60 -> -5.0% .. +6.0%
        if (h == 0) {
            h = 4;
        }
        return h / 10.0;
    }

    private JsonNode resolveImageUris(JsonNode node) {
        JsonNode imageUris = node.path("image_uris");
        if (imageUris.isObject() && textOrNull(imageUris.path("normal")) != null) {
            return imageUris;
        }
        JsonNode faces = node.path("card_faces");
        if (faces.isArray() && faces.size() > 0) {
            JsonNode faceUris = faces.get(0).path("image_uris");
            if (faceUris.isObject() && textOrNull(faceUris.path("normal")) != null) {
                return faceUris;
            }
        }
        return null;
    }

    private String resolveManaCostRaw(JsonNode node) {
        String mana = textOrNull(node.path("mana_cost"));
        if (mana != null) {
            return mana;
        }
        JsonNode faces = node.path("card_faces");
        if (faces.isArray() && faces.size() > 0) {
            return textOrNull(faces.get(0).path("mana_cost"));
        }
        return null;
    }

    private String joinManaSymbols(String manaCostRaw) {
        if (manaCostRaw == null || manaCostRaw.isBlank()) {
            return "";
        }
        List<String> symbols = new ArrayList<>();
        Matcher matcher = MANA_SYMBOL_PATTERN.matcher(manaCostRaw);
        while (matcher.find()) {
            symbols.add(matcher.group(1));
        }
        return String.join(",", symbols);
    }

    private String resolveTypeLine(JsonNode node) {
        String typeLine = textOrNull(node.path("type_line"));
        if (typeLine != null) {
            return typeLine;
        }
        JsonNode faces = node.path("card_faces");
        if (faces.isArray() && faces.size() > 0) {
            String faceType = textOrNull(faces.get(0).path("type_line"));
            if (faceType != null) {
                return faceType;
            }
        }
        return "Card";
    }

    private String resolveOracleText(JsonNode node) {
        String text = textOrNull(node.path("oracle_text"));
        if (text != null) {
            return text;
        }
        JsonNode faces = node.path("card_faces");
        if (faces.isArray() && faces.size() > 0) {
            List<String> parts = new ArrayList<>();
            for (int i = 0; i < faces.size(); i++) {
                String faceText = textOrNull(faces.get(i).path("oracle_text"));
                if (faceText != null) {
                    parts.add(faceText);
                }
            }
            return String.join("\n//\n", parts);
        }
        return "";
    }

    private String extractLegalFormats(JsonNode legalitiesNode) {
        if (legalitiesNode == null || !legalitiesNode.isObject()) {
            return "";
        }
        List<String> legal = new ArrayList<>();
        for (Map.Entry<String, JsonNode> entry : legalitiesNode.properties()) {
            if ("legal".equalsIgnoreCase(textOrNull(entry.getValue()))) {
                legal.add(entry.getKey());
            }
        }
        return String.join(",", legal);
    }

    private BigDecimal parsePrice(JsonNode pricesNode) {
        if (pricesNode != null && pricesNode.isObject()) {
            for (String key : List.of("eur", "eur_foil", "usd")) {
                String raw = textOrNull(pricesNode.path(key));
                if (raw != null) {
                    try {
                        BigDecimal parsed = new BigDecimal(raw).setScale(2, RoundingMode.HALF_UP);
                        if (parsed.compareTo(BigDecimal.ZERO) > 0) {
                            return parsed;
                        }
                    } catch (NumberFormatException ignored) {
                        // Try next price key
                    }
                }
            }
        }
        return new BigDecimal("1.00");
    }

    private String mapRarityToSpanish(String rarity) {
        if (rarity == null) {
            return "Rara";
        }
        return switch (rarity.toLowerCase(Locale.ROOT)) {
            case "mythic" -> "Mítica";
            case "rare" -> "Rara";
            case "uncommon" -> "Infrecuente";
            case "common" -> "Común";
            default -> "Rara";
        };
    }

    private String generateUniqueSlug(String scryfallId, String name, String setCode, Set<String> existingSlugs) {
        String base;
        if (scryfallId != null && !scryfallId.isBlank()) {
            base = scryfallId;
        } else {
            String sanitized = (name + "-" + setCode)
                    .toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9]+", "-")
                    .replaceAll("^-|-$", "");
            base = sanitized.isEmpty() ? "card-" + System.nanoTime() : sanitized;
        }

        if (!existingSlugs.contains(base)) {
            return base;
        }
        int suffix = 2;
        while (existingSlugs.contains(base + "-" + suffix)) {
            suffix++;
        }
        return base + "-" + suffix;
    }

    private String textOrNull(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        String value = node.asString();
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private String truncate(String text, int maxLen) {
        if (text == null) {
            return "";
        }
        return text.length() <= maxLen ? text : text.substring(0, maxLen);
    }
}
