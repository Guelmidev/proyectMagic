package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.dto.DeckDtos.DeckTokenDto;
import com.canjemtg.entity.Card;
import com.canjemtg.repository.CardRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ScryfallService {

    private static final int MAX_LIVE_RESULTS = 24;
    private static final long CACHE_TTL_MS = 5 * 60 * 1000L;
    private static final int MAX_CACHE_ENTRIES = 100;
    private static final long MIN_REQUEST_INTERVAL_MS = 120L;
    private static final Pattern MANA_SYMBOL_PATTERN = Pattern.compile("\\{([^}]+)\\}");
    private static final Set<String> SKIPPED_SET_TYPES = Set.of(
            "funny", "memorabilia", "minigame", "alchemy", "token",
            "vanguard", "planechase", "archenemy");
    private static final Set<String> SKIPPED_BORDER_COLORS = Set.of("silver", "gold");
    private static final Set<String> SKIPPED_LAYOUTS = Set.of(
            "token", "double_faced_token", "emblem", "art_series", "memorabilia",
            "planar", "scheme", "vanguard");

    private record CacheEntry(List<CardDto> results, long expiresAt) {
    }

    private record TokenCacheEntry(List<DeckTokenDto> tokens, long expiresAt) {
    }

    private record BatchCollectionResult(List<Map<String, Object>> cards, boolean hadNetworkError) {
    }

    private final RestClient restClient;
    private final CardRepository cardRepository;
    private final CardMapper cardMapper;
    private final ConcurrentHashMap<String, CacheEntry> searchCache = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, TokenCacheEntry> tokenCache = new ConcurrentHashMap<>();
    private long lastRequestTimeMs = 0L;

    public ScryfallService(
            @Value("${app.scryfall.base-url:https://api.scryfall.com}") String baseUrl,
            @Value("${app.scryfall.user-agent:CanjeMTG/1.0}") String userAgent,
            CardRepository cardRepository,
            CardMapper cardMapper) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(8));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", userAgent)
                .defaultHeader("Accept", "application/json")
                .build();
        this.cardRepository = cardRepository;
        this.cardMapper = cardMapper;
    }

    @SuppressWarnings("unchecked")
    public List<DeckTokenDto> fetchTokensForCards(List<Card> cards) {
        if (cards == null || cards.isEmpty()) {
            return List.of();
        }

        List<String> cacheKeyParts = new ArrayList<>();
        List<Map<String, String>> identifiers = new ArrayList<>();
        Set<String> seenIds = new LinkedHashSet<>();

        for (Card c : cards) {
            if (c == null || c.getName() == null || c.getName().isBlank()) {
                continue;
            }
            String scryId = c.getScryfallId();
            if (scryId != null && !scryId.isBlank()) {
                String k = "id:" + scryId.trim().toLowerCase(Locale.ROOT);
                if (seenIds.add(k)) {
                    cacheKeyParts.add(k);
                    identifiers.add(Map.of("id", scryId.trim()));
                }
            } else {
                String k = "name:" + c.getName().trim().toLowerCase(Locale.ROOT);
                if (seenIds.add(k)) {
                    cacheKeyParts.add(k);
                    identifiers.add(Map.of("name", c.getName().trim()));
                }
            }
        }

        if (identifiers.isEmpty()) {
            return List.of();
        }

        cacheKeyParts.sort(String::compareTo);
        String cacheKey = String.join("|", cacheKeyParts);
        long now = System.currentTimeMillis();
        TokenCacheEntry cached = tokenCache.get(cacheKey);
        if (cached != null && cached.expiresAt() > now) {
            return cached.tokens();
        }

        // Map tokenId -> metadata & list of deck cards that create it
        Map<String, Set<String>> tokenCreators = new LinkedHashMap<>();
        Map<String, Map<String, Object>> tokenPartFallback = new LinkedHashMap<>();

        BatchCollectionResult deckBatch = postCollectionBatched(identifiers);
        List<Map<String, Object>> deckCardsRaw = deckBatch.cards();
        for (Map<String, Object> rawCard : deckCardsRaw) {
            String cardName = str(rawCard.get("name"), "Carta");
            Object partsObj = rawCard.get("all_parts");
            if (!(partsObj instanceof List<?> parts)) {
                continue;
            }
            for (Object partItem : parts) {
                if (!(partItem instanceof Map<?, ?> rawPart)) {
                    continue;
                }
                Map<String, Object> part = (Map<String, Object>) rawPart;
                String component = str(part.get("component"), "").toLowerCase(Locale.ROOT);
                String partType = str(part.get("type_line"), "");
                String partTypeLower = partType.toLowerCase(Locale.ROOT);
                boolean isTokenOrEmblem = "token".equals(component)
                        || partTypeLower.contains("token")
                        || partTypeLower.contains("emblem");
                if (!isTokenOrEmblem) {
                    continue;
                }
                String tokenId = str(part.get("id"), "");
                if (tokenId.isBlank()) {
                    continue;
                }
                tokenCreators.computeIfAbsent(tokenId, ignored -> new LinkedHashSet<>()).add(cardName);
                tokenPartFallback.putIfAbsent(tokenId, part);
            }
        }

        if (tokenCreators.isEmpty()) {
            if (!deckBatch.hadNetworkError()) {
                tokenCache.put(cacheKey, new TokenCacheEntry(List.of(), now + CACHE_TTL_MS * 2));
            }
            return List.of();
        }

        List<Map<String, String>> tokenIdentifiers = tokenCreators.keySet().stream()
                .map(id -> Map.of("id", id))
                .toList();
        BatchCollectionResult tokenBatch = postCollectionBatched(tokenIdentifiers);
        List<Map<String, Object>> tokenCardsRaw = tokenBatch.cards();
        Map<String, Map<String, Object>> tokenById = new HashMap<>();
        for (Map<String, Object> rawTok : tokenCardsRaw) {
            String id = str(rawTok.get("id"), "");
            if (!id.isBlank()) {
                tokenById.put(id, rawTok);
            }
        }

        List<DeckTokenDto> results = new ArrayList<>();
        for (Map.Entry<String, Set<String>> entry : tokenCreators.entrySet()) {
            String tokenId = entry.getKey();
            List<String> creators = new ArrayList<>(entry.getValue());
            Map<String, Object> raw = tokenById.get(tokenId);
            if (raw != null) {
                Map<String, Object> imgUris = resolveTokenImageUris(raw);
                String imgNormal = imgUris != null ? str(imgUris.get("normal"), "") : "";
                String imgSmall = imgUris != null ? str(imgUris.get("small"), imgNormal) : imgNormal;
                List<String> colors = extractStringList(raw.get("colors"));
                String power = str(raw.get("power"), "");
                String toughness = str(raw.get("toughness"), "");
                results.add(new DeckTokenDto(
                        tokenId,
                        str(raw.get("name"), "Token"),
                        str(raw.get("type_line"), "Token"),
                        resolveTokenOracle(raw),
                        power.isBlank() ? null : power,
                        toughness.isBlank() ? null : toughness,
                        colors,
                        imgNormal.isBlank() ? null : imgNormal,
                        imgSmall.isBlank() ? null : imgSmall,
                        creators));
            } else {
                Map<String, Object> fallback = tokenPartFallback.get(tokenId);
                results.add(new DeckTokenDto(
                        tokenId,
                        fallback != null ? str(fallback.get("name"), "Token") : "Token",
                        fallback != null ? str(fallback.get("type_line"), "Token") : "Token",
                        "",
                        null,
                        null,
                        List.of(),
                        null,
                        null,
                        creators));
            }
        }

        results.sort(Comparator.comparing(DeckTokenDto::name, String.CASE_INSENSITIVE_ORDER));
        if (!deckBatch.hadNetworkError() && !tokenBatch.hadNetworkError()) {
            if (tokenCache.size() >= MAX_CACHE_ENTRIES) {
                tokenCache.clear();
            }
            tokenCache.put(cacheKey, new TokenCacheEntry(results, now + CACHE_TTL_MS * 2));
        }
        return results;
    }

    @SuppressWarnings("unchecked")
    private BatchCollectionResult postCollectionBatched(List<Map<String, String>> identifiers) {
        List<Map<String, Object>> collected = new ArrayList<>();
        boolean hadNetworkError = false;
        int chunkSize = 75;
        for (int i = 0; i < identifiers.size(); i += chunkSize) {
            List<Map<String, String>> chunk = identifiers.subList(i, Math.min(i + chunkSize, identifiers.size()));
            try {
                throttleRequest();
                Map<String, Object> response = restClient.post()
                        .uri("/cards/collection")
                        .body(Map.of("identifiers", chunk))
                        .retrieve()
                        .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                if (response != null && response.get("data") instanceof List<?> dataList) {
                    for (Object item : dataList) {
                        if (item instanceof Map<?, ?> mapItem) {
                            collected.add((Map<String, Object>) mapItem);
                        }
                    }
                }
            } catch (RestClientException ignored) {
                hadNetworkError = true;
            }
        }
        return new BatchCollectionResult(collected, hadNetworkError);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> resolveTokenImageUris(Map<String, Object> raw) {
        if (raw.get("image_uris") instanceof Map<?, ?> uris) {
            return (Map<String, Object>) uris;
        }
        if (raw.get("card_faces") instanceof List<?> faces && !faces.isEmpty() && faces.get(0) instanceof Map<?, ?> face) {
            if (face.get("image_uris") instanceof Map<?, ?> faceUris) {
                return (Map<String, Object>) faceUris;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private String resolveTokenOracle(Map<String, Object> raw) {
        String text = str(raw.get("oracle_text"), "");
        if (!text.isBlank()) {
            return text;
        }
        if (raw.get("card_faces") instanceof List<?> faces && !faces.isEmpty() && faces.get(0) instanceof Map<?, ?> face) {
            return str(((Map<String, Object>) face).get("oracle_text"), "");
        }
        return "";
    }

    private List<String> extractStringList(Object obj) {
        if (!(obj instanceof List<?> list)) {
            return List.of();
        }
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item != null && !String.valueOf(item).isBlank()) {
                out.add(String.valueOf(item));
            }
        }
        return out;
    }

    private String str(Object obj, String fallback) {
        if (obj == null) {
            return fallback;
        }
        String s = String.valueOf(obj).trim();
        return s.isEmpty() ? fallback : s;
    }

    @SuppressWarnings("unchecked")
    @Transactional(readOnly = true)
    public List<CardDto> listPrintsByName(String cardName) {
        if (cardName == null || cardName.isBlank()) {
            return List.of();
        }
        String trimmed = cardName.trim();
        String cacheKey = "prints::" + trimmed.toLowerCase(Locale.ROOT);
        long now = System.currentTimeMillis();
        CacheEntry cached = searchCache.get(cacheKey);
        if (cached != null && cached.expiresAt() > now) {
            return cached.results();
        }

        Map<String, Object> body;
        try {
            throttleRequest();
            String exactQuery = "!\"" + trimmed.replace("\"", "") + "\" game:paper -is:funny -border:silver -border:gold";
            body = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/cards/search")
                            .queryParam("q", exactQuery)
                            .queryParam("unique", "prints")
                            .queryParam("order", "released")
                            .build())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (HttpClientErrorException.NotFound ex) {
            return List.of();
        } catch (RestClientException ex) {
            return List.of();
        }

        Object dataObj = body != null ? body.get("data") : null;
        if (!(dataObj instanceof List<?> rawList)) {
            return List.of();
        }

        List<Map<String, Object>> filteredMaps = new ArrayList<>();
        List<String> scryfallIds = new ArrayList<>();
        for (Object item : rawList) {
            if (filteredMaps.size() >= 30) {
                break;
            }
            if (!(item instanceof Map<?, ?> rawMap)) {
                continue;
            }
            Map<String, Object> cardMap = (Map<String, Object>) rawMap;
            if (!isPlayablePaperCard(cardMap)) {
                continue;
            }
            filteredMaps.add(cardMap);
            String sfId = asString(cardMap.get("id"));
            if (sfId != null && !sfId.isBlank()) {
                scryfallIds.add(sfId);
            }
        }

        Map<String, Card> existingByScryfallId = new HashMap<>();
        if (!scryfallIds.isEmpty()) {
            for (Card existing : cardRepository.findByScryfallIdIn(scryfallIds)) {
                if (existing.getScryfallId() != null) {
                    existingByScryfallId.put(existing.getScryfallId(), existing);
                }
            }
        }

        List<CardDto> prints = new ArrayList<>();
        for (Map<String, Object> cardMap : filteredMaps) {
            CardDto mapped = mapScryfallCard(cardMap, existingByScryfallId);
            if (mapped != null) {
                prints.add(mapped);
            }
        }

        if (searchCache.size() >= MAX_CACHE_ENTRIES) {
            searchCache.clear();
        }
        searchCache.put(cacheKey, new CacheEntry(prints, now + CACHE_TTL_MS * 2));
        return prints;
    }

    @SuppressWarnings("unchecked")
    @Transactional(readOnly = true)
    public List<CardDto> searchLive(String query) {
        if (query == null || query.isBlank()) {
            return List.of();
        }

        String normalizedKey = query.trim().toLowerCase(Locale.ROOT);
        long now = System.currentTimeMillis();
        CacheEntry cached = searchCache.get(normalizedKey);
        if (cached != null && cached.expiresAt() > now) {
            return cached.results();
        }

        Map<String, Object> body;
        try {
            throttleRequest();
            body = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/cards/search")
                            .queryParam("q", query.trim())
                            .queryParam("order", "eur")
                            .build())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (HttpClientErrorException.NotFound ex) {
            cacheResults(normalizedKey, List.of());
            return List.of();
        } catch (HttpClientErrorException.BadRequest ex) {
            cacheResults(normalizedKey, List.of());
            return List.of();
        } catch (HttpClientErrorException.TooManyRequests ex) {
            return List.of();
        } catch (RestClientException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudo consultar la API de Scryfall en este momento");
        }

        if (body == null || !(body.get("data") instanceof List<?> rawList)) {
            cacheResults(normalizedKey, List.of());
            return List.of();
        }

        List<Map<String, Object>> cardMaps = new ArrayList<>();
        List<String> scryfallIds = new ArrayList<>();
        for (Object item : rawList) {
            if (cardMaps.size() >= MAX_LIVE_RESULTS) {
                break;
            }
            if (item instanceof Map<?, ?> rawMap) {
                Map<String, Object> cardMap = (Map<String, Object>) rawMap;
                if (!isPlayablePaperCard(cardMap)) {
                    continue;
                }
                cardMaps.add(cardMap);
                String sfId = asString(cardMap.get("id"));
                if (sfId != null && !sfId.isBlank()) {
                    scryfallIds.add(sfId);
                }
            }
        }

        Map<String, Card> existingByScryfallId = new HashMap<>();
        if (!scryfallIds.isEmpty()) {
            for (Card existing : cardRepository.findByScryfallIdIn(scryfallIds)) {
                if (existing.getScryfallId() != null) {
                    existingByScryfallId.put(existing.getScryfallId(), existing);
                }
            }
        }

        List<CardDto> results = new ArrayList<>();
        for (Map<String, Object> cardMap : cardMaps) {
            CardDto dto = mapScryfallCard(cardMap, existingByScryfallId);
            if (dto != null) {
                results.add(dto);
            }
        }
        List<CardDto> immutableResults = List.copyOf(results);
        cacheResults(normalizedKey, immutableResults);
        return immutableResults;
    }

    private synchronized void throttleRequest() {
        long now = System.currentTimeMillis();
        long elapsed = now - lastRequestTimeMs;
        if (elapsed < MIN_REQUEST_INTERVAL_MS) {
            try {
                Thread.sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
            }
        }
        lastRequestTimeMs = System.currentTimeMillis();
    }

    private void cacheResults(String key, List<CardDto> results) {
        long now = System.currentTimeMillis();
        if (searchCache.size() >= MAX_CACHE_ENTRIES) {
            searchCache.entrySet().removeIf(e -> e.getValue().expiresAt() <= now);
            if (searchCache.size() >= MAX_CACHE_ENTRIES) {
                searchCache.clear();
            }
        }
        searchCache.put(key, new CacheEntry(results, now + CACHE_TTL_MS));
    }

    private boolean isPlayablePaperCard(Map<String, Object> cardMap) {
        if (Boolean.TRUE.equals(cardMap.get("digital"))) {
            return false;
        }
        String setType = str(cardMap.get("set_type"), "").toLowerCase(Locale.ROOT);
        if (SKIPPED_SET_TYPES.contains(setType)) {
            return false;
        }
        String borderColor = str(cardMap.get("border_color"), "").toLowerCase(Locale.ROOT);
        if (SKIPPED_BORDER_COLORS.contains(borderColor)) {
            return false;
        }
        if ("acorn".equalsIgnoreCase(str(cardMap.get("security_stamp"), ""))) {
            return false;
        }
        String layout = str(cardMap.get("layout"), "").toLowerCase(Locale.ROOT);
        if (SKIPPED_LAYOUTS.contains(layout)) {
            return false;
        }
        return true;
    }

    private boolean isAllowedImageUrl(String url) {
        if (url == null || url.isBlank()) {
            return true;
        }
        String trimmed = url.trim();
        return trimmed.startsWith("https://cards.scryfall.io/")
                || trimmed.startsWith("https://api.scryfall.com/cards/named?");
    }

    @Transactional
    public CardDto importCard(CardDto dto) {
        if (dto == null || dto.name() == null || dto.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Datos de carta inválidos para importar");
        }
        if (!isAllowedImageUrl(dto.imageNormalUrl()) || !isAllowedImageUrl(dto.imageSmallUrl())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "URL de imagen no permitida");
        }

        if (dto.scryfallId() != null && !dto.scryfallId().isBlank()) {
            Optional<Card> existingByScryfall = cardRepository.findByScryfallId(dto.scryfallId().trim());
            if (existingByScryfall.isPresent()) {
                return cardMapper.toDto(existingByScryfall.get());
            }
        }

        if (dto.slug() != null && !dto.slug().isBlank()) {
            Optional<Card> existingBySlug = cardRepository.findBySlug(dto.slug().trim());
            if (existingBySlug.isPresent()) {
                return cardMapper.toDto(existingBySlug.get());
            }
        }

        String setCode = (dto.setCode() == null || dto.setCode().isBlank())
                ? "MTG"
                : dto.setCode().trim().toUpperCase(Locale.ROOT);

        if (dto.scryfallId() == null || dto.scryfallId().isBlank()) {
            Optional<Card> existingByNameAndSet = cardRepository.findFirstByNameIgnoreCaseAndSetCodeIgnoreCase(
                    dto.name().trim(), setCode);
            if (existingByNameAndSet.isPresent()) {
                return cardMapper.toDto(existingByNameAndSet.get());
            }
        }

        Card card = new Card();
        card.setScryfallId(dto.scryfallId() != null && !dto.scryfallId().isBlank() ? dto.scryfallId().trim() : null);
        card.setSlug(generateUniqueSlug(dto.scryfallId(), dto.slug(), dto.name(), setCode));
        card.setName(dto.name().trim());
        card.setSetCode(setCode);
        card.setRarity(dto.rarity() != null && !dto.rarity().isBlank() ? dto.rarity().trim() : "Rara");
        card.setCmc(dto.cmc() != null ? dto.cmc() : 0.0);
        card.setManaCost(CardMapper.joinCsv(dto.mana()));
        card.setTypeLine(dto.typeLine() != null && !dto.typeLine().isBlank() ? dto.typeLine().trim() : "Card");
        card.setFormats(CardMapper.joinCsv(dto.formats()));
        card.setOracleText(truncate(dto.oracleText(), 2000));
        card.setImageNormalUrl(dto.imageNormalUrl());
        card.setImageSmallUrl(dto.imageSmallUrl() != null ? dto.imageSmallUrl() : dto.imageNormalUrl());
        BigDecimal safePrice = new BigDecimal("1.00");
        if (dto.priceEur() != null && dto.priceEur().compareTo(new BigDecimal("0.05")) >= 0) {
            safePrice = dto.priceEur()
                    .min(new BigDecimal("50000.00"))
                    .setScale(2, RoundingMode.HALF_UP);
        }
        double safeTrend = dto.trend7d() != null
                ? Math.max(-99.9, Math.min(99.9, dto.trend7d()))
                : 0.0;
        card.setPriceEur(safePrice);
        card.setTrend7d(safeTrend);
        card.setFoil(Boolean.TRUE.equals(dto.foil()));
        card.setConditionGrade("NM");
        card.setSeller("MadridSingles");
        card.setTags("recent");

        Card saved = cardRepository.save(card);
        searchCache.clear();
        return cardMapper.toDto(saved);
    }

    @SuppressWarnings("unchecked")
    private CardDto mapScryfallCard(Map<String, Object> cardMap, Map<String, Card> existingByScryfallId) {
        String scryfallId = asString(cardMap.get("id"));
        String name = asString(cardMap.get("name"));
        if (name == null || name.isBlank()) {
            return null;
        }

        String setCode = asString(cardMap.get("set"));
        setCode = (setCode == null || setCode.isBlank()) ? "MTG" : setCode.toUpperCase(Locale.ROOT);

        String rarity = mapRarityToSpanish(asString(cardMap.get("rarity")));
        Double cmc = asDouble(cardMap.get("cmc"), 0.0);

        List<Map<String, Object>> faces = extractFaces(cardMap);
        Map<String, Object> firstFace = faces.isEmpty() ? null : faces.get(0);

        String manaCostRaw = asString(cardMap.get("mana_cost"));
        if ((manaCostRaw == null || manaCostRaw.isBlank()) && firstFace != null) {
            manaCostRaw = asString(firstFace.get("mana_cost"));
        }
        List<String> mana = parseManaSymbols(manaCostRaw);

        String typeLine = asString(cardMap.get("type_line"));
        if ((typeLine == null || typeLine.isBlank()) && firstFace != null) {
            typeLine = asString(firstFace.get("type_line"));
        }
        if (typeLine == null || typeLine.isBlank()) {
            typeLine = "Card";
        }

        String oracleText = asString(cardMap.get("oracle_text"));
        if ((oracleText == null || oracleText.isBlank()) && !faces.isEmpty()) {
            List<String> faceTexts = new ArrayList<>();
            for (Map<String, Object> face : faces) {
                String text = asString(face.get("oracle_text"));
                if (text != null && !text.isBlank()) {
                    faceTexts.add(text);
                }
            }
            oracleText = String.join("\n//\n", faceTexts);
        }
        oracleText = truncate(oracleText, 2000);

        Map<String, Object> imageUris = asMap(cardMap.get("image_uris"));
        if (imageUris == null && firstFace != null) {
            imageUris = asMap(firstFace.get("image_uris"));
        }

        String imageNormalUrl = imageUris != null ? asString(imageUris.get("normal")) : null;
        String imageSmallUrl = imageUris != null ? asString(imageUris.get("small")) : null;
        if (imageNormalUrl == null) {
            imageNormalUrl = imageSmallUrl;
        }
        if (imageSmallUrl == null) {
            imageSmallUrl = imageNormalUrl;
        }

        List<String> formats = new ArrayList<>();
        Map<String, Object> legalities = asMap(cardMap.get("legalities"));
        if (legalities != null) {
            for (Map.Entry<String, Object> entry : legalities.entrySet()) {
                if ("legal".equalsIgnoreCase(asString(entry.getValue()))) {
                    formats.add(entry.getKey());
                }
            }
        }

        Map<String, Object> prices = asMap(cardMap.get("prices"));
        BigDecimal priceEur = parsePrice(prices);
        boolean foilOnly = prices != null
                && asString(prices.get("eur")) == null
                && asString(prices.get("eur_foil")) != null;

        Long persistedId = null;
        String slug = buildSlug(name, setCode, scryfallId);
        if (scryfallId != null && !scryfallId.isBlank()) {
            Card existing = existingByScryfallId.get(scryfallId);
            if (existing != null) {
                persistedId = existing.getId();
                slug = existing.getSlug();
            }
        }

        return new CardDto(
                persistedId,
                scryfallId,
                slug,
                name,
                setCode,
                rarity,
                cmc,
                mana,
                typeLine,
                formats,
                oracleText,
                imageNormalUrl,
                imageSmallUrl,
                priceEur,
                0.0,
                foilOnly,
                "NM",
                "MadridSingles",
                List.of("recent")
        );
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> extractFaces(Map<String, Object> cardMap) {
        Object rawFaces = cardMap.get("card_faces");
        if (!(rawFaces instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, Object>> faces = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> map) {
                faces.add((Map<String, Object>) map);
            }
        }
        return faces;
    }

    private BigDecimal parsePrice(Map<String, Object> prices) {
        if (prices == null) {
            return new BigDecimal("1.00");
        }
        for (String key : List.of("eur", "eur_foil", "usd")) {
            String raw = asString(prices.get(key));
            if (raw != null && !raw.isBlank()) {
                try {
                    BigDecimal parsed = new BigDecimal(raw.trim()).setScale(2, RoundingMode.HALF_UP);
                    if (parsed.compareTo(BigDecimal.ZERO) > 0) {
                        return parsed;
                    }
                } catch (NumberFormatException ignored) {
                    // Try next price key
                }
            }
        }
        return new BigDecimal("1.00");
    }

    private List<String> parseManaSymbols(String manaCost) {
        if (manaCost == null || manaCost.isBlank()) {
            return List.of();
        }
        List<String> symbols = new ArrayList<>();
        Matcher matcher = MANA_SYMBOL_PATTERN.matcher(manaCost);
        while (matcher.find()) {
            symbols.add(matcher.group(1));
        }
        return symbols;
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

    private String buildSlug(String name, String setCode, String scryfallId) {
        if (scryfallId != null && !scryfallId.isBlank()) {
            return scryfallId.trim();
        }
        String sanitized = (name + "-" + setCode)
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        return sanitized.isEmpty() ? "card-" + System.currentTimeMillis() : sanitized;
    }

    private String generateUniqueSlug(String scryfallId, String requestedSlug, String name, String setCode) {
        String candidate = (scryfallId != null && !scryfallId.isBlank())
                ? scryfallId.trim()
                : (requestedSlug != null && !requestedSlug.isBlank()
                        ? requestedSlug.trim()
                        : buildSlug(name, setCode, null));

        if (cardRepository.findBySlug(candidate).isEmpty()) {
            return candidate;
        }
        int suffix = 2;
        while (cardRepository.findBySlug(candidate + "-" + suffix).isPresent()) {
            suffix++;
        }
        return candidate + "-" + suffix;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> asMap(Object obj) {
        if (obj instanceof Map<?, ?> map) {
            return (Map<String, Object>) map;
        }
        return null;
    }

    private String asString(Object obj) {
        return obj == null ? null : String.valueOf(obj);
    }

    private Double asDouble(Object obj, double fallback) {
        if (obj instanceof Number num) {
            return num.doubleValue();
        }
        if (obj instanceof String str && !str.isBlank()) {
            try {
                return Double.parseDouble(str.trim());
            } catch (NumberFormatException ignored) {
                return fallback;
            }
        }
        return fallback;
    }

    private String truncate(String text, int maxLen) {
        if (text == null) {
            return "";
        }
        return text.length() <= maxLen ? text : text.substring(0, maxLen);
    }
}
