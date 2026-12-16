package com.canjemtg;

import static org.hamcrest.Matchers.blankOrNullString;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.canjemtg.entity.Card;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.service.ScryfallBulkSyncService;
import com.jayway.jsonpath.JsonPath;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@ActiveProfiles("test")
class CanjeMtgApiIntegrationTests {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private CardRepository cardRepository;

    @Autowired
    private ScryfallBulkSyncService scryfallBulkSyncService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    private String registerFreshUser(String prefix) throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String handle = prefix + "_" + suffix;
        String email = handle + "@test.canje.gg";
        String body = """
                {
                  "handle": "%s",
                  "email": "%s",
                  "password": "secret123"
                }
                """.formatted(handle, email);

        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andReturn();

        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    private String loginAsOgAdmin() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emailOrHandle": "admin@test.canje.gg",
                                  "password": "TestAdmin27!"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.handle", is("@guelmi27")))
                .andExpect(jsonPath("$.role", is("ADMIN")))
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.token");
    }

    private Card findSeededCard(String slug) {
        return cardRepository.findBySlug(slug)
                .orElseThrow(() -> new IllegalStateException("Seeded card not found: " + slug));
    }

    // =========================================================================
    // 1. Auth (/api/auth)
    // =========================================================================

    @Test
    void registerNewUserAndFetchMeWithToken() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String handle = "planeswalker_" + suffix;
        String email = handle + "@test.canje.gg";

        MvcResult regResult = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "%s",
                                  "email": "%s",
                                  "password": "password123"
                                }
                                """.formatted(handle, email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.handle", is("@" + handle)))
                .andReturn();

        String token = JsonPath.read(regResult.getResponse().getContentAsString(), "$.token");

        mockMvc.perform(get("/api/auth/me")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loggedIn", is(true)))
                .andExpect(jsonPath("$.handle", is("@" + handle)))
                .andExpect(jsonPath("$.email", is(email)));
    }

    @Test
    void loginWithSeededDemoUserSucceeds() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emailOrHandle": "admin@test.canje.gg",
                                  "password": "TestAdmin27!"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.handle", is("@guelmi27")))
                .andExpect(jsonPath("$.role", is("ADMIN")));
    }

    @Test
    void loginWithWrongPasswordReturns401() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emailOrHandle": "admin@test.canje.gg",
                                  "password": "wrong-password"
                                }
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    @Test
    void registerDuplicateEmailReturns409() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "otro_usuario_dup",
                                  "email": "admin@test.canje.gg",
                                  "password": "password123"
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    // =========================================================================
    // 2. Cards & MTG Syntax (/api/cards)
    // =========================================================================

    @Test
    void listCardsReturnsSeededCatalog() throws Exception {
        mockMvc.perform(get("/api/cards"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(14))))
                .andExpect(jsonPath("$[0].name", notNullValue()));
    }

    @Test
    void filterCardsByMtgSyntaxCreatureCmcAndBlueColor() throws Exception {
        mockMvc.perform(get("/api/cards")
                        .param("q", "t:creature cmc<=2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[*].typeLine", everyItem(containsString("Creature"))))
                .andExpect(jsonPath("$[*].cmc", everyItem(lessThanOrEqualTo(2.0))));

        mockMvc.perform(get("/api/cards")
                        .param("q", "c:u"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[*].mana", everyItem(hasItem("U"))));
    }

    @Test
    void getCardDetailReturnsThreeVerifiedSellerOffers() throws Exception {
        Card ring = findSeededCard("ring");

        mockMvc.perform(get("/api/cards/{id}", ring.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.card.id", is(ring.getId().intValue())))
                .andExpect(jsonPath("$.card.name", is("The One Ring")))
                .andExpect(jsonPath("$.offers", hasSize(3)))
                .andExpect(jsonPath("$.offers[*].seller", not(empty())));
    }

    @Test
    void getUnknownCardReturns404JsonError() throws Exception {
        mockMvc.perform(get("/api/cards/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    // =========================================================================
    // 3. Decks (/api/decks)
    // =========================================================================

    @Test
    void listDecksReturnsSeededDecksWithCardFormatsPopulated() throws Exception {
        String adminToken = loginAsOgAdmin();
        mockMvc.perform(get("/api/decks")
                        .header("X-Auth-Token", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[0].groups", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[0].groups[0].cards[0].formats", hasSize(greaterThanOrEqualTo(1))));
    }

    @Test
    void createDeckValidatesFormat() throws Exception {
        String token = registerFreshUser("deck_fmt");

        mockMvc.perform(post("/api/decks")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Izzet Murktide",
                                  "format": "Modern"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name", is("Izzet Murktide")))
                .andExpect(jsonPath("$.format", is("Modern")));

        mockMvc.perform(post("/api/decks")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Invalid Format Deck",
                                  "format": "FormatoInventado"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    @Test
    void commanderDeckEnforcesSingleCopyLimit() throws Exception {
        String token = registerFreshUser("cmd_limit");
        Card solRing = findSeededCard("solring");

        MvcResult deckResult = mockMvc.perform(post("/api/decks")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Commander Singleton Test",
                                  "format": "Commander"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        Number deckId = JsonPath.read(deckResult.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(post("/api/decks/{id}/cards", deckId.longValue())
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "delta": 1
                                }
                                """.formatted(solRing.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/decks/{id}/cards", deckId.longValue())
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "delta": 1
                                }
                                """.formatted(solRing.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    @Test
    void importDeckListImportsLocalSeededCardsWithoutNetwork() throws Exception {
        String token = registerFreshUser("deck_import");

        MvcResult deckResult = mockMvc.perform(post("/api/decks")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Local Import Commander",
                                  "format": "Commander"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        Number deckId = JsonPath.read(deckResult.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(post("/api/decks/{id}/import", deckId.longValue())
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "deckList": "1 Sol Ring [CMM]\\n1 Esper Sentinel [MH2]"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.importedCount", is(2)))
                .andExpect(jsonPath("$.notFound", empty()))
                .andExpect(jsonPath("$.deck.groups", hasSize(greaterThanOrEqualTo(1))));
    }

    // =========================================================================
    // 4. Cart, Server-Side Pricing & Checkout (/api/cart, /api/orders)
    // =========================================================================

    @Test
    void addToCartIgnoresManipulatedClientPrice() throws Exception {
        String token = registerFreshUser("cart_price");
        Card ring = findSeededCard("ring");

        mockMvc.perform(post("/api/cart/items")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "seller": "MadridSingles",
                                  "conditionGrade": "NM",
                                  "unitPrice": 0.01,
                                  "quantity": 1
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].unitPrice", is(ring.getPriceEur().doubleValue())))
                .andExpect(jsonPath("$.subtotal", is(ring.getPriceEur().doubleValue())));
    }

    @Test
    void addToCartKeepsDifferentConditionGradesDistinct() throws Exception {
        String token = registerFreshUser("cart_cond");
        Card bow = findSeededCard("bow");

        mockMvc.perform(post("/api/cart/items")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "seller": "MadridSingles",
                                  "conditionGrade": "NM",
                                  "quantity": 1
                                }
                                """.formatted(bow.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/cart/items")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "seller": "MadridSingles",
                                  "conditionGrade": "EX",
                                  "quantity": 1
                                }
                                """.formatted(bow.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.totalUnits", is(2)))
                .andExpect(jsonPath("$.items[*].conditionGrade", containsInAnyOrder("NM", "EX")));
    }

    @Test
    void checkoutCreatesOrderClearsCartAndAddsCardsToInventory() throws Exception {
        String token = registerFreshUser("checkout");
        Card sentinel = findSeededCard("sentinel");

        mockMvc.perform(post("/api/cart/items")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "seller": "BarnaCards",
                                  "conditionGrade": "NM",
                                  "quantity": 2
                                }
                                """.formatted(sentinel.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUnits", is(2)));

        MvcResult checkoutResult = mockMvc.perform(post("/api/cart/checkout")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderId", notNullValue()))
                .andExpect(jsonPath("$.cart.items", empty()))
                .andReturn();

        Number orderId = JsonPath.read(checkoutResult.getResponse().getContentAsString(), "$.orderId");

        mockMvc.perform(get("/api/orders")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(orderId.intValue())))
                .andExpect(jsonPath("$[0].status", is("COMPLETADO")));

        mockMvc.perform(get("/api/cart")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", empty()));

        mockMvc.perform(get("/api/inventory")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].cardId", is(sentinel.getId().intValue())))
                .andExpect(jsonPath("$.items[0].quantity", is(2)));
    }

    // =========================================================================
    // 5. Inventory & Wishlist (/api/inventory, /api/wishlist)
    // =========================================================================

    @Test
    void getInventoryReturnsItemsKpisAndPortfolioHistory() throws Exception {
        String adminToken = loginAsOgAdmin();
        mockMvc.perform(get("/api/inventory")
                        .header("X-Auth-Token", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.kpis.totalCards", greaterThan(0)))
                .andExpect(jsonPath("$.kpis.totalValue", greaterThan(0.0)))
                .andExpect(jsonPath("$.history", hasSize(greaterThanOrEqualTo(1))));
    }

    @Test
    void inventoryReturnsRealProfitLossAndPortfolioAnalytics() throws Exception {
        String token = registerFreshUser("inv_pnl");
        Card ring = findSeededCard("ring");
        Card fow = findSeededCard("fow");

        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "quantity": 1,
                                  "conditionGrade": "NM",
                                  "unitPrice": 70.00
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "quantity": 2,
                                  "conditionGrade": "EX",
                                  "unitPrice": 75.00
                                }
                                """.formatted(fow.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].unitPrice", is(70.0)))
                .andExpect(jsonPath("$.items[0].marketPrice", is(89.5)))
                .andExpect(jsonPath("$.items[0].profitLoss", is(19.5)))
                .andExpect(jsonPath("$.items[0].profitLossPct", is(27.9)))
                .andExpect(jsonPath("$.items[0].colors", hasItem("C")))
                .andExpect(jsonPath("$.items[1].unitPrice", is(75.0)))
                .andExpect(jsonPath("$.items[1].marketPrice", is(68.0)))
                .andExpect(jsonPath("$.items[1].profitLoss", is(-14.0)))
                .andExpect(jsonPath("$.items[1].profitLossPct", is(-9.3)))
                .andExpect(jsonPath("$.items[1].colors", hasItem("U")))
                .andExpect(jsonPath("$.kpis.totalValue", is(225.5)))
                .andExpect(jsonPath("$.kpis.totalCost", is(220.0)))
                .andExpect(jsonPath("$.kpis.totalProfitLoss", is(5.5)))
                .andExpect(jsonPath("$.kpis.totalProfitLossPct", is(2.5)))
                .andExpect(jsonPath("$.analytics.byColor", hasSize(2)))
                .andExpect(jsonPath("$.analytics.byColor[0].label", is("U")))
                .andExpect(jsonPath("$.analytics.byColor[1].label", is("C")))
                .andExpect(jsonPath("$.analytics.byRarity", hasSize(1)))
                .andExpect(jsonPath("$.analytics.byRarity[0].label", is("Mítica")))
                .andExpect(jsonPath("$.analytics.bySet", hasSize(2)))
                .andExpect(jsonPath("$.analytics.bySet[0].label", is("DMR")));
    }

    @Test
    void exportInventoryCsvReturnsValidCsvWithHeaderAndRows() throws Exception {
        String token = registerFreshUser("inv_csv_exp");
        Card sheoldred = findSeededCard("sheoldred");
        Card ring = findSeededCard("ring");

        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "quantity": 1,
                                  "conditionGrade": "NM",
                                  "unitPrice": 55.00
                                }
                                """.formatted(sheoldred.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "quantity": 2,
                                  "conditionGrade": "EX",
                                  "unitPrice": 78.50
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isOk());

        MvcResult result = mockMvc.perform(get("/api/inventory/export.csv")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", containsString("text/csv")))
                .andExpect(header().string("Content-Disposition", containsString("canje-mtg-coleccion.csv")))
                .andReturn();

        String csv = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("name,set_code,quantity,condition,unit_price\n"));
        assertTrue(csv.contains("\"Sheoldred, the Apocalypse\",DMU,1,NM,55.00\n"));
        assertTrue(csv.contains("The One Ring,LTR,2,EX,78.50\n"));
    }

    @Test
    void importInventoryCsvParsesQuotedNamesMergesQuantitiesAndUpdatesPnl() throws Exception {
        String token = registerFreshUser("inv_csv_imp");

        String firstCsv = "name,set_code,quantity,condition,unit_price\n"
                + "\"Sheoldred, the Apocalypse\",DMU,1,NM,50.00\n"
                + "The One Ring,LTR,1,NM,80.00\n";

        mockMvc.perform(post("/api/inventory/import-csv")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "csv": "%s"
                                }
                                """.formatted(firstCsv.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.importedRows", is(2)))
                .andExpect(jsonPath("$.skippedRows", is(0)))
                .andExpect(jsonPath("$.notFound", empty()))
                .andExpect(jsonPath("$.inventory.items", hasSize(2)));

        String secondCsv = "\"Sheoldred, the Apocalypse\",DMU,1,NM,60.00\n";

        mockMvc.perform(post("/api/inventory/import-csv")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "csv": "%s"
                                }
                                """.formatted(secondCsv.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.importedRows", is(1)))
                .andExpect(jsonPath("$.skippedRows", is(0)))
                .andExpect(jsonPath("$.inventory.items", hasSize(2)))
                .andExpect(jsonPath("$.inventory.items[0].name", is("Sheoldred, the Apocalypse")))
                .andExpect(jsonPath("$.inventory.items[0].quantity", is(2)))
                .andExpect(jsonPath("$.inventory.items[0].unitPrice", is(55.0)))
                .andExpect(jsonPath("$.inventory.items[0].marketPrice", is(64.5)))
                .andExpect(jsonPath("$.inventory.items[0].profitLoss", is(19.0)))
                .andExpect(jsonPath("$.inventory.kpis.totalCost", is(190.0)))
                .andExpect(jsonPath("$.inventory.kpis.totalValue", is(218.5)))
                .andExpect(jsonPath("$.inventory.kpis.totalProfitLoss", is(28.5)));
    }

    @Test
    void toggleWishlistUpdatesWishlistCards() throws Exception {
        String token = registerFreshUser("wishlist");
        Card rhystic = findSeededCard("rhystic");

        mockMvc.perform(post("/api/wishlist/{cardId}/toggle", rhystic.getId())
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inWishlist", is(true)))
                .andExpect(jsonPath("$.wishlistCount", is(1)));

        mockMvc.perform(get("/api/wishlist/cards")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(rhystic.getId().intValue())))
                .andExpect(jsonPath("$[0].name", is("Rhystic Study")));

        mockMvc.perform(post("/api/wishlist/{cardId}/toggle", rhystic.getId())
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inWishlist", is(false)))
                .andExpect(jsonPath("$.wishlistCount", is(0)));

        mockMvc.perform(get("/api/wishlist/cards")
                        .header("X-Auth-Token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", empty()));
    }

    // =========================================================================
    // 6. Trades State Machine (/api/trades)
    // =========================================================================

    @Test
    void createTradeWithEmptySideReturns400() throws Exception {
        String token = registerFreshUser("trade_empty");
        Card ring = findSeededCard("ring");

        mockMvc.perform(post("/api/trades")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "partnerHandle": "@iker_mtg",
                                  "myCardIds": [],
                                  "theirCardIds": [%d]
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    @Test
    void tradeLifecycleTransitionsAndBlocksReopeningClosedProposal() throws Exception {
        String token = registerFreshUser("trade_flow");
        Card myCard = findSeededCard("bow");
        Card theirCard = findSeededCard("rhystic");

        MvcResult createResult = mockMvc.perform(post("/api/trades")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "partnerHandle": "@iker_mtg",
                                  "myCardIds": [%d],
                                  "theirCardIds": [%d]
                                }
                                """.formatted(myCard.getId(), theirCard.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("PENDIENTE")))
                .andExpect(jsonPath("$.myItemsCount", is(1)))
                .andExpect(jsonPath("$.theirItemsCount", is(1)))
                .andReturn();

        Number proposalId = JsonPath.read(createResult.getResponse().getContentAsString(), "$.id");

        mockMvc.perform(patch("/api/trades/{id}/status", proposalId.longValue())
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "status": "RECHAZADO"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("RECHAZADO")));

        mockMvc.perform(patch("/api/trades/{id}/status", proposalId.longValue())
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "status": "PENDIENTE"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    // =========================================================================
    // 7. GlobalExceptionHandler & Scryfall URL Validation
    // =========================================================================

    @Test
    void malformedJsonAndInvalidScryfallImageUrlReturn400() throws Exception {
        mockMvc.perform(post("/api/decks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{malformed-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));

        String token = registerFreshUser("evil_url_test");
        mockMvc.perform(post("/api/scryfall/import")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Evil Card",
                                  "setCode": "EVL",
                                  "imageNormalUrl": "https://evil.example.com/x.png"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", not(blankOrNullString())));
    }

    // =========================================================================
    // 8. Scryfall Bulk Data Streaming Sync & Scalable Catalog
    // =========================================================================

    @Test
    void bulkImportFromStreamInsertsNewCardsUpdatesExistingAndSkipsTokens() throws Exception {
        String mockBulkJson = """
                [
                  {
                    "id": "11111111-1111-1111-1111-111111111111",
                    "name": "Lightning Bolt",
                    "set": "lea",
                    "layout": "normal",
                    "rarity": "common",
                    "cmc": 1.0,
                    "mana_cost": "{R}",
                    "type_line": "Instant",
                    "oracle_text": "Lightning Bolt deals 3 damage to any target.",
                    "legalities": { "modern": "legal", "commander": "legal", "legacy": "legal", "standard": "not_legal" },
                    "image_uris": {
                      "normal": "https://cards.scryfall.io/normal/front/1/1/lightning-bolt.jpg",
                      "small": "https://cards.scryfall.io/small/front/1/1/lightning-bolt.jpg"
                    },
                    "prices": { "eur": "1.75" }
                  },
                  {
                    "id": "22222222-2222-2222-2222-222222222222",
                    "name": "Sol Ring",
                    "set": "cmm",
                    "layout": "normal",
                    "rarity": "uncommon",
                    "cmc": 1.0,
                    "mana_cost": "{1}",
                    "type_line": "Artifact",
                    "oracle_text": "{T}: Add {C}{C}.",
                    "legalities": { "commander": "legal", "vintage": "restricted" },
                    "image_uris": {
                      "normal": "https://cards.scryfall.io/normal/front/2/2/sol-ring.jpg",
                      "small": "https://cards.scryfall.io/small/front/2/2/sol-ring.jpg"
                    },
                    "prices": { "eur": "2.50" }
                  },
                  {
                    "id": "33333333-3333-3333-3333-333333333333",
                    "name": "Treasure Token",
                    "set": "tcmm",
                    "layout": "token",
                    "rarity": "common",
                    "cmc": 0.0,
                    "type_line": "Token Artifact — Treasure",
                    "image_uris": {
                      "normal": "https://cards.scryfall.io/normal/front/3/3/treasure.jpg"
                    },
                    "prices": { "eur": "0.20" }
                  }
                ]
                """;

        int processed = scryfallBulkSyncService.importFromStream(
                new ByteArrayInputStream(mockBulkJson.getBytes(StandardCharsets.UTF_8)));

        assertEquals(2, processed);
        assertTrue(cardRepository.findByNameIgnoreCase("Lightning Bolt").isPresent());
        assertTrue(cardRepository.findByNameIgnoreCase("Treasure Token").isEmpty());

        Card updatedSolRing = findSeededCard("solring");
        assertEquals(0, new BigDecimal("2.50").compareTo(updatedSolRing.getPriceEur()));

        mockMvc.perform(get("/api/cards")
                        .param("q", "Lightning Bolt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[*].name", hasItem("Lightning Bolt")));
    }

    @Test
    void syncStatusEndpointReturnsCurrentState() throws Exception {
        mockMvc.perform(get("/api/scryfall/sync/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bulkType", is("oracle_cards")))
                .andExpect(jsonPath("$.totalCardsInDb", greaterThanOrEqualTo(14)));
    }

    @Test
    void listCardsRespectsLimitParameter() throws Exception {
        mockMvc.perform(get("/api/cards")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(5)));
    }

    @Test
    void randomCardsEndpointReturnsBoundedSample() throws Exception {
        mockMvc.perform(get("/api/cards/random")
                        .param("limit", "8"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(8)))
                .andExpect(jsonPath("$[*].name", everyItem(notNullValue())))
                .andExpect(jsonPath("$[*].priceEur", everyItem(notNullValue())));
    }

    // =========================================================================
    // 9. Security, News & Admin Panel (/api/news, /api/admin)
    // =========================================================================

    @Test
    void guestsCannotAccessPrivateEndpointsButCanReadNewsAndMarket() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loggedIn", is(false)))
                .andExpect(jsonPath("$.role", is("GUEST")));

        mockMvc.perform(get("/api/decks"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/inventory"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/cart"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(4))));
    }

    @Test
    void adminCanPromoteUserPublishNewsAndBlockUser() throws Exception {
        String adminToken = loginAsOgAdmin();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String handle = "new_mod_" + suffix;
        String email = handle + "@test.canje.gg";

        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "%s",
                                  "email": "%s",
                                  "password": "secret123"
                                }
                                """.formatted(handle, email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role", is("USER")))
                .andReturn();
        String userToken = JsonPath.read(reg.getResponse().getContentAsString(), "$.token");

        // Regular user cannot access admin overview or publish news
        mockMvc.perform(get("/api/admin/overview")
                        .header("X-Auth-Token", userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/news")
                        .header("X-Auth-Token", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Intento no autorizado",
                                  "content": "No debería dejarme publicar esto"
                                }
                                """))
                .andExpect(status().isForbidden());

        // Admin inspects overview and finds the newly registered user
        MvcResult overviewRes = mockMvc.perform(get("/api/admin/overview")
                        .header("X-Auth-Token", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stats.adminCount", greaterThanOrEqualTo(1)))
                .andReturn();

        Number targetUserId = JsonPath.read(
                overviewRes.getResponse().getContentAsString(),
                "$.users[?(@.email == '" + email + "')].id"
        ) instanceof java.util.List<?> list && !list.isEmpty() ? (Number) list.get(0) : null;
        assertTrue(targetUserId != null, "Registered user should appear in admin overview");

        // Admin promotes user to ADMIN
        mockMvc.perform(patch("/api/admin/users/{id}/role", targetUserId.longValue())
                        .header("X-Auth-Token", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "role": "ADMIN" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role", is("ADMIN")));

        // Promoted user can now publish and delete news
        MvcResult createdNews = mockMvc.perform(post("/api/news")
                        .header("X-Auth-Token", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Noticia creada por nuevo admin",
                                  "category": "Comunidad",
                                  "content": "Contenido de prueba publicado tras el ascenso a Admin.",
                                  "pinned": true
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.authorHandle", is("@" + handle)))
                .andReturn();

        Number newsId = JsonPath.read(createdNews.getResponse().getContentAsString(), "$.id");
        mockMvc.perform(delete("/api/news/{id}", newsId.longValue())
                        .header("X-Auth-Token", userToken))
                .andExpect(status().isNoContent());

        // Admin blocks the user -> existing token immediately revoked and login returns 403
        mockMvc.perform(patch("/api/admin/users/{id}/status", targetUserId.longValue())
                        .header("X-Auth-Token", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "active": false }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active", is(false)));

        mockMvc.perform(get("/api/decks")
                        .header("X-Auth-Token", userToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emailOrHandle": "%s",
                                  "password": "secret123"
                                }
                                """.formatted(email)))
                .andExpect(status().isForbidden());
    }

    @Test
    void userCanChangeOwnPasswordAndAdminCanResetUserPassword() throws Exception {
        String adminToken = loginAsOgAdmin();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String handle = "pw_user_" + suffix;
        String email = handle + "@test.canje.gg";

        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "%s",
                                  "email": "%s",
                                  "password": "oldPassword1"
                                }
                                """.formatted(handle, email)))
                .andExpect(status().isCreated())
                .andReturn();
        String oldToken = JsonPath.read(reg.getResponse().getContentAsString(), "$.token");

        // User changes own password -> token rotates, old password no longer works
        MvcResult changed = mockMvc.perform(post("/api/auth/change-password")
                        .header("X-Auth-Token", oldToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "currentPassword": "oldPassword1",
                                  "newPassword": "newPassword2"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andReturn();
        String newToken = JsonPath.read(changed.getResponse().getContentAsString(), "$.token");

        // Old token is revoked
        mockMvc.perform(get("/api/decks")
                        .header("X-Auth-Token", oldToken))
                .andExpect(status().isUnauthorized());

        // New token works
        mockMvc.perform(get("/api/decks")
                        .header("X-Auth-Token", newToken))
                .andExpect(status().isOk());

        // Admin resets the user's password
        MvcResult overviewRes = mockMvc.perform(get("/api/admin/overview")
                        .header("X-Auth-Token", adminToken))
                .andExpect(status().isOk())
                .andReturn();
        Number targetUserId = JsonPath.read(
                overviewRes.getResponse().getContentAsString(),
                "$.users[?(@.email == '" + email + "')].id"
        ) instanceof java.util.List<?> list && !list.isEmpty() ? (Number) list.get(0) : null;
        assertTrue(targetUserId != null);

        mockMvc.perform(patch("/api/admin/users/{id}/password", targetUserId.longValue())
                        .header("X-Auth-Token", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "newPassword": "adminReset3" }
                                """))
                .andExpect(status().isNoContent());

        // Login works with admin-reset password
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "emailOrHandle": "%s",
                                  "password": "adminReset3"
                                }
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()));
    }

    @Test
    void regressionGuardsForHandlesScryfallImportMvcErrorsAndNorteCardsPricing() throws Exception {
        // 1. Handle with quotes/XSS characters rejected with 400
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "@o'reilly",
                                  "email": "xss_guard@test.canje.gg",
                                  "password": "password123"
                                }
                                """))
                .andExpect(status().isBadRequest());

        // 2. Scryfall import requires authentication
        mockMvc.perform(post("/api/scryfall/import")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Fake Lotus",
                                  "setCode": "LEA",
                                  "priceEur": 99999999.99
                                }
                                """))
                .andExpect(status().isUnauthorized());

        // 3. GlobalExceptionHandler returns proper 4xx instead of 500
        mockMvc.perform(get("/api/scryfall/search"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/cards"))
                .andExpect(status().isMethodNotAllowed());

        // 4. NorteCards discount only applies to EX, not NM
        String token = registerFreshUser("norte_price");
        Card ring = findSeededCard("ring");
        mockMvc.perform(post("/api/cart/items")
                        .header("X-Auth-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "seller": "NorteCards",
                                  "conditionGrade": "NM",
                                  "quantity": 1
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].conditionGrade", is("NM")))
                .andExpect(jsonPath("$.items[0].unitPrice", is(ring.getPriceEur().doubleValue())));
    }

    @Test
    void friendCanViewAcceptedFriendDecksOnly() throws Exception {
        String tokenA = registerFreshUser("deck_friend_a");
        String tokenB = registerFreshUser("deck_friend_b");

        MvcResult meA = mockMvc.perform(get("/api/social/overview").header("X-Auth-Token", tokenA))
                .andExpect(status().isOk())
                .andReturn();
        Number idA = JsonPath.read(meA.getResponse().getContentAsString(), "$.ranking[0].userId");
        String handleA = JsonPath.read(meA.getResponse().getContentAsString(), "$.ranking[0].handle");

        MvcResult meB = mockMvc.perform(get("/api/social/overview").header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andReturn();
        Number idB = JsonPath.read(meB.getResponse().getContentAsString(), "$.ranking[0].userId");

        // User A creates a deck and adds a card
        MvcResult createdDeck = mockMvc.perform(post("/api/decks")
                        .header("X-Auth-Token", tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Mazo Secreto A",
                                  "format": "Commander"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        Number deckId = JsonPath.read(createdDeck.getResponse().getContentAsString(), "$.id");

        Card ring = findSeededCard("ring");
        mockMvc.perform(post("/api/decks/{deckId}/cards", deckId.longValue())
                        .header("X-Auth-Token", tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cardId": %d,
                                  "delta": 1
                                }
                                """.formatted(ring.getId())))
                .andExpect(status().isOk());

        // Non-friend B cannot view A's decks
        mockMvc.perform(get("/api/social/friends/{friendId}/decks", idA.longValue())
                        .header("X-Auth-Token", tokenB))
                .andExpect(status().isForbidden());

        // B sends friend request to A, and A accepts it
        MvcResult reqRes = mockMvc.perform(post("/api/social/requests")
                        .header("X-Auth-Token", tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "handleOrEmail": "%s" }
                                """.formatted(handleA)))
                .andExpect(status().isOk())
                .andReturn();
        Number friendshipId = JsonPath.read(reqRes.getResponse().getContentAsString(), "$.outgoingRequests[0].friendshipId");

        // Still pending -> still forbidden
        mockMvc.perform(get("/api/social/friends/{friendId}/decks", idA.longValue())
                        .header("X-Auth-Token", tokenB))
                .andExpect(status().isForbidden());

        // A accepts the request
        mockMvc.perform(post("/api/social/requests/{id}/accept", friendshipId.longValue())
                        .header("X-Auth-Token", tokenA))
                .andExpect(status().isOk());

        // Now B can view A's decks with full grouped cards
        mockMvc.perform(get("/api/social/friends/{friendId}/decks", idA.longValue())
                        .header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.userId", is(idA.intValue())))
                .andExpect(jsonPath("$.decks", hasSize(greaterThanOrEqualTo(2))))
                .andExpect(jsonPath("$.decks[1].name", is("Mazo Secreto A")))
                .andExpect(jsonPath("$.decks[1].format", is("Commander")))
                .andExpect(jsonPath("$.decks[1].groups[0].cards[0].name", is(ring.getName())));

        // Self can also query own decks endpoint
        mockMvc.perform(get("/api/social/friends/{friendId}/decks", idB.longValue())
                        .header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.isMe", is(true)));
    }

    @Test
    void twoUserTradeTransfersCardsBetweenInventories() throws Exception {
        String tokenA = registerFreshUser("trader_a");
        String tokenB = registerFreshUser("trader_b");

        MvcResult ovB = mockMvc.perform(get("/api/social/overview").header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andReturn();
        String handleB = JsonPath.read(ovB.getResponse().getContentAsString(), "$.ranking[0].handle");

        Card cardA = findSeededCard("ring");
        Card cardB = findSeededCard("rhystic");

        // A owns cardA; B owns cardB
        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "cardId": %d, "quantity": 1, "conditionGrade": "NM" }
                                """.formatted(cardA.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/inventory")
                        .header("X-Auth-Token", tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "cardId": %d, "quantity": 1, "conditionGrade": "NM" }
                                """.formatted(cardB.getId())))
                .andExpect(status().isOk());

        // A proposes trade to B
        MvcResult propRes = mockMvc.perform(post("/api/trades")
                        .header("X-Auth-Token", tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "partnerHandle": "%s",
                                  "myCardIds": [%d],
                                  "theirCardIds": [%d]
                                }
                                """.formatted(handleB, cardA.getId(), cardB.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.direction", is("SENT")))
                .andExpect(jsonPath("$.canAccept", is(false)))
                .andReturn();
        Number proposalId = JsonPath.read(propRes.getResponse().getContentAsString(), "$.id");

        // A cannot self-accept a real 2-user trade
        mockMvc.perform(patch("/api/trades/{id}/status", proposalId.longValue())
                        .header("X-Auth-Token", tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "status": "ACEPTADO" }
                                """))
                .andExpect(status().isForbidden());

        // B sees it as RECEIVED with canAccept = true
        mockMvc.perform(get("/api/trades/workbench")
                        .header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.proposals[0].id", is(proposalId.intValue())))
                .andExpect(jsonPath("$.proposals[0].direction", is("RECEIVED")))
                .andExpect(jsonPath("$.proposals[0].canAccept", is(true)));

        // B accepts -> cards swap between A and B inventories
        mockMvc.perform(patch("/api/trades/{id}/status", proposalId.longValue())
                        .header("X-Auth-Token", tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "status": "ACEPTADO" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("ACEPTADO")));

        // Verify A now has cardB and no longer has cardA
        mockMvc.perform(get("/api/inventory").header("X-Auth-Token", tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].cardId", is(cardB.getId().intValue())));

        // Verify B now has cardA and no longer has cardB
        mockMvc.perform(get("/api/inventory").header("X-Auth-Token", tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].cardId", is(cardA.getId().intValue())));
    }

    @Test
    void forgotPasswordEndpointAlwaysReturnsGenericOkAndRejectsInvalidToken() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "recover_" + suffix + "@test.canje.gg";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "handle": "rec_%s",
                                  "email": "%s",
                                  "password": "oldpassword123"
                                }
                                """.formatted(suffix, email)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "email": "%s" }
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message", containsString("30 minutos")));

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "token": "invalid-token-xyz", "newPassword": "newpassword123" }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void authConfigAndGoogleLoginRejectUnconfiguredOrInvalidToken() throws Exception {
        mockMvc.perform(get("/api/auth/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.googleEnabled", is(false)));

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "credential": "fake.google.token" }
                                """))
                .andExpect(status().isServiceUnavailable());
    }
}
