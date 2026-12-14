package com.canjemtg.service;

import com.canjemtg.dto.CardDtos.CardDto;
import com.canjemtg.entity.Card;
import com.canjemtg.repository.CardRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ScryfallService {

    private static final int MAX_LIVE_RESULTS = 24;
    private static final Pattern MANA_SYMBOL_PATTERN = Pattern.compile("\\{([^}]+)\\}");

    private final RestClient restClient;
    private final CardRepository cardRepository;
    private final CardMapper cardMapper;

    public ScryfallService(
            @Value("${app.scryfall.base-url:https://api.scryfall.com}") String baseUrl,
            @Value("${app.scryfall.user-agent:CanjeMTG/1.0}") String userAgent,
            CardRepository cardRepository,
            CardMapper cardMapper) {
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("User-Agent", userAgent)
                .defaultHeader("Accept", "application/json")
                .build();
        this.cardRepository = cardRepository;
        this.cardMapper = cardMapper;
    }

    @SuppressWarnings("unchecked")
    @Transactional(readOnly = true)
    public List<CardDto> searchLive(String query) {
        if (query == null || query.isBlank()) {
            return List.of();
        }

        Map<String, Object> body;
        try {
            body = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/cards/search")
                            .queryParam("q", query.trim())
                            .queryParam("order", "eur")
                            .build())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (HttpClientErrorException.NotFound ex) {
            return List.of();
        } catch (HttpClientErrorException.BadRequest ex) {
            return List.of();
        } catch (RestClientException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudo consultar la API de Scryfall en este momento");
        }

        if (body == null || !(body.get("data") instanceof List<?> rawList)) {
            return List.of();
        }

        List<CardDto> results = new ArrayList<>();
        for (Object item : rawList) {
            if (results.size() >= MAX_LIVE_RESULTS) {
                break;
            }
            if (item instanceof Map<?, ?> rawMap) {
                Map<String, Object> cardMap = (Map<String, Object>) rawMap;
                CardDto dto = mapScryfallCard(cardMap);
                if (dto != null) {
                    results.add(dto);
                }
            }
        }
        return results;
    }

    @Transactional
    public CardDto importCard(CardDto dto) {
        if (dto == null || dto.name() == null || dto.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Datos de carta inválidos para importar");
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

        Optional<Card> existingByNameAndSet = cardRepository.findByNameIgnoreCaseAndSetCodeIgnoreCase(
                dto.name().trim(), setCode);
        if (existingByNameAndSet.isPresent()) {
            return cardMapper.toDto(existingByNameAndSet.get());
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
        card.setPriceEur(dto.priceEur() != null && dto.priceEur().compareTo(BigDecimal.ZERO) > 0
                ? dto.priceEur().setScale(2, RoundingMode.HALF_UP)
                : new BigDecimal("1.00"));
        card.setTrend7d(dto.trend7d() != null ? dto.trend7d() : 0.0);
        card.setFoil(Boolean.TRUE.equals(dto.foil()));
        card.setConditionGrade("NM");
        card.setSeller("MadridSingles");
        card.setTags("recent");

        Card saved = cardRepository.save(card);
        return cardMapper.toDto(saved);
    }

    @SuppressWarnings("unchecked")
    private CardDto mapScryfallCard(Map<String, Object> cardMap) {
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
            Optional<Card> existing = cardRepository.findByScryfallId(scryfallId);
            if (existing.isPresent()) {
                persistedId = existing.get().getId();
                slug = existing.get().getSlug();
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
