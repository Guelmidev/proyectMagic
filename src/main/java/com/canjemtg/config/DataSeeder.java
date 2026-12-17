package com.canjemtg.config;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.DeckCard;
import com.canjemtg.entity.DirectMessage;
import com.canjemtg.entity.Friendship;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.entity.NewsArticle;
import com.canjemtg.entity.PortfolioSnapshot;
import com.canjemtg.entity.WishlistItem;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.CartItemRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.DirectMessageRepository;
import com.canjemtg.repository.FriendshipRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.repository.MarketOrderRepository;
import com.canjemtg.repository.NewsArticleRepository;
import com.canjemtg.repository.PasswordResetTokenRepository;
import com.canjemtg.repository.PortfolioSnapshotRepository;
import com.canjemtg.repository.TradeProposalRepository;
import com.canjemtg.repository.WishlistItemRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private static final String CAT_CREATURES = "Criaturas";
    private static final String CAT_SPELLS = "Instantáneos / Conjuros";
    private static final String CAT_ARTIFACTS_ENCHANTMENTS = "Artefactos / Encantamientos";
    private static final String CAT_LANDS = "Tierras";

    @Value("${app.seed.admin-handle:@guelmi27}")
    private String ogHandle;

    @Value("${app.seed.admin-email:}")
    private String ogEmail;

    @Value("${app.seed.admin-password:}")
    private String ogPassword;

    @Value("${app.seed.demo-users:false}")
    private boolean seedDemoUsers;

    @Value("${app.seed.reset-users:false}")
    private boolean resetUsersOnBoot;

    private final AppUserRepository appUserRepository;
    private final CardRepository cardRepository;
    private final CartItemRepository cartItemRepository;
    private final DeckRepository deckRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final MarketOrderRepository marketOrderRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final TradeProposalRepository tradeProposalRepository;
    private final WishlistItemRepository wishlistItemRepository;
    private final PortfolioSnapshotRepository portfolioSnapshotRepository;
    private final FriendshipRepository friendshipRepository;
    private final DirectMessageRepository directMessageRepository;
    private final NewsArticleRepository newsArticleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (resetUsersOnBoot) {
            purgeAllUsersAndRelatedData();
        }
        backfillUserDefaults();

        if (appUserRepository.count() > 0 && cardRepository.count() > 0) {
            ensureOgAdminAccount();
            ensureSylvanTutor();
            if (seedDemoUsers) {
                ensureSocialDemoData();
            }
            ensureInitialNews();
            return;
        }

        AppUser ogUser = ensureOgAdminAccount();

        if (seedDemoUsers && appUserRepository.findByHandleIgnoreCase("@iker_mtg").isEmpty()) {
            AppUser partner = new AppUser("@iker_mtg", "iker@canje.gg", passwordEncoder.encode("canje123"));
            partner.setReputation(99.4);
            partner.setShipmentsCount(64);
            partner.setRole("USER");
            partner.setActive(true);
            appUserRepository.save(partner);
        }

        Map<String, Card> cards = seedCards();

        if (ogUser != null && deckRepository.findByOwnerOrderByIdAsc(ogUser).isEmpty()) {
            seedDecks(ogUser, cards);
        }

        if (ogUser != null && inventoryItemRepository.findByOwnerOrderByIdAsc(ogUser).isEmpty()) {
            BigDecimal portfolioTotal = seedInventory(ogUser, cards);
            if (portfolioSnapshotRepository.findByOwnerOrderByRecordedAtAsc(ogUser).isEmpty()) {
                seedPortfolioSnapshots(ogUser, portfolioTotal);
            }
        }

        if (ogUser != null && wishlistItemRepository.findByOwner(ogUser).isEmpty()) {
            Card ring = cards.get("ring");
            if (ring != null) {
                wishlistItemRepository.save(new WishlistItem(ogUser, ring));
            }
        }

        if (seedDemoUsers) {
            ensureSocialDemoData();
        }
        ensureInitialNews();
    }

    private void purgeAllUsersAndRelatedData() {
        passwordResetTokenRepository.deleteAll();
        directMessageRepository.deleteAll();
        friendshipRepository.deleteAll();
        cartItemRepository.deleteAll();
        marketOrderRepository.deleteAll();
        tradeProposalRepository.deleteAll();
        wishlistItemRepository.deleteAll();
        portfolioSnapshotRepository.deleteAll();
        inventoryItemRepository.deleteAll();
        deckRepository.deleteAll();
        appUserRepository.deleteAll();
        appUserRepository.flush();
    }

    private void backfillUserDefaults() {
        List<AppUser> all = appUserRepository.findAll();
        boolean changed = false;
        for (AppUser u : all) {
            if (u.getRole() == null || u.getRole().isBlank()) {
                u.setRole("USER");
                changed = true;
            }
            if (u.getActive() == null) {
                u.setActive(true);
                changed = true;
            }
        }
        if (changed) {
            appUserRepository.saveAll(all);
        }
    }

    private AppUser ensureOgAdminAccount() {
        String normalizedHandle = (ogHandle == null || ogHandle.isBlank()) ? "@guelmi27" : ogHandle.trim();
        if (!normalizedHandle.startsWith("@")) {
            normalizedHandle = "@" + normalizedHandle;
        }
        String normalizedEmail = (ogEmail == null) ? "" : ogEmail.trim().toLowerCase();

        AppUser og = appUserRepository.findByHandleIgnoreCase(normalizedHandle)
                .or(() -> appUserRepository.findByHandleIgnoreCase("@usuario_mtg"))
                .or(() -> !normalizedEmail.isBlank() ? appUserRepository.findByEmailIgnoreCase(normalizedEmail) : java.util.Optional.empty())
                .or(() -> appUserRepository.findByEmailIgnoreCase("coleccionista@canje.gg"))
                .orElse(null);

        if (og == null) {
            if (normalizedEmail.isBlank() || ogPassword == null || ogPassword.isBlank()) {
                return null;
            }
            AppUser created = new AppUser(normalizedHandle, normalizedEmail, passwordEncoder.encode(ogPassword));
            created.setReputation(99.8);
            created.setShipmentsCount(128);
            created.setRole("ADMIN");
            created.setActive(true);
            return appUserRepository.save(created);
        }

        boolean needsSave = false;
        boolean migratedFromLegacy = !normalizedHandle.equals(og.getHandle());
        if (migratedFromLegacy) {
            og.setHandle(normalizedHandle);
            og.setAuthToken(null);
            og.setAuthTokenExpiresAt(null);
            needsSave = true;
        }
        if (!normalizedEmail.isBlank() && !normalizedEmail.equalsIgnoreCase(og.getEmail())) {
            og.setEmail(normalizedEmail);
            needsSave = true;
        }
        if (!og.isAdmin()) {
            og.setRole("ADMIN");
            needsSave = true;
        }
        if (!og.isActiveAccount()) {
            og.setActive(true);
            needsSave = true;
        }
        if ((og.getPasswordHash() == null || og.getPasswordHash().isBlank() || migratedFromLegacy)
                && ogPassword != null && !ogPassword.isBlank()) {
            og.setPasswordHash(passwordEncoder.encode(ogPassword));
            needsSave = true;
        }

        return needsSave ? appUserRepository.save(og) : og;
    }

    private void ensureInitialNews() {
        if (newsArticleRepository.count() > 0) {
            return;
        }
        String author = (ogHandle == null || ogHandle.isBlank()) ? "@guelmi27" : ogHandle.trim();
        LocalDateTime now = LocalDateTime.now();
        List<NewsArticle> starterNews = List.of(
                NewsArticle.builder()
                        .title("¡Inauguramos la pestaña de Noticias en CANJE · MTG!")
                        .category("Anuncio")
                        .summary("Nuevo sistema de cuentas seguras, panel de administración y tablón oficial de novedades (con un 200% más de humo editorial).")
                        .content("Bienvenidos a la nueva sección de Noticias de CANJE · MTG.\n\n"
                                + "A partir de hoy estrenamos cuentas individuales protegidas con hash BCrypt y tokens cifrados, además de un panel de administración para mantener la plataforma ordenada.\n\n"
                                + "Si estás leyendo esto antes de abrir un sobre, recuerda la regla de oro: nunca hagas mulligan a 5 con dos tierras y un sueño. Aquí iremos publicando novedades de la web, torneos improvisados, avisos importantes y texto de relleno de altísima calidad.")
                        .authorHandle(author)
                        .pinned(true)
                        .createdAt(now.minusHours(2))
                        .updatedAt(now.minusHours(2))
                        .build(),
                NewsArticle.builder()
                        .title("Estudio científico confirma que la tostada siempre cae del lado de la mermelada... salvo si llevas fundas mate")
                        .category("Off-Topic")
                        .summary("Un laboratorio completamente inventado en Albacete analizó 4.200 desayunos y descubrió una correlación sospechosa con el mana screw.")
                        .content("Tras semanas de investigación intensiva sin presupuesto, nuestro comité editorial puede confirmar que las leyes de la física siguen operando en contra de tu curva de maná.\n\n"
                                + "Entre las conclusiones más relevantes del informe:\n"
                                + "- El 87% de los jugadores que dicen 'mi mazo es casual nivel 7' juegan turnos extra en turno 4.\n"
                                + "- El café de máquina sabe un 14% mejor si acabas de ganar con 1 vida restante.\n"
                                + "- Las palomas de la plaza están organizando su propia liga de Pauper y van líderes en el suizo.")
                        .authorHandle(author)
                        .pinned(false)
                        .createdAt(now.minusDays(1))
                        .updatedAt(now.minusDays(1))
                        .build(),
                NewsArticle.builder()
                        .title("Guía definitiva para sobrevivir a una partida de Commander de 4 horas sin perder la cordura")
                        .category("Comunidad")
                        .summary("Hidratación, snacks que no manchen las cartas y cómo negociar pacíficamente mientras escondes un Cyclonic Rift en la mano.")
                        .content("Todo el mundo conoce ese momento en el turno 11 en el que hay 47 triggers en la pila, nadie recuerda quién es el Monarca y alguien acaba de jugar un efecto de caos.\n\n"
                                + "Consejos de supervivencia:\n"
                                + "1. Lleva dados de sobra; el que pide dados prestados siempre acaba con 19 contadores +1/+1.\n"
                                + "2. Si alguien pregunta '¿tienes respuesta?', responde siempre 'depende de a quién ataques'.\n"
                                + "3. Nunca subestimes al jugador que lleva tres turnos diciendo que 'no está haciendo nada'.")
                        .authorHandle(author)
                        .pinned(false)
                        .createdAt(now.minusDays(3))
                        .updatedAt(now.minusDays(3))
                        .build(),
                NewsArticle.builder()
                        .title("Notas del parche 2.7: imágenes más rápidas y seguridad reforzada")
                        .category("Parche")
                        .summary("Hemos optimizado la carga de imágenes de Scryfall, añadido precarga progresiva en el inspector y blindado el acceso a colecciones privadas.")
                        .content("Resumen técnico de las mejoras desplegadas hoy:\n\n"
                                + "- Preconexión directa al CDN de Scryfall y carga prioritaria para las primeras cartas visibles.\n"
                                + "- Inspector 63:88 con carga progresiva instantánea y debounce al pasar el ratón.\n"
                                + "- Autenticación obligatoria para Mazos, Colección, Cesta, Intercambios y Amigos.\n"
                                + "- Nuevo Panel de Administración exclusivo para gestionar roles, cuentas y noticias.")
                        .authorHandle(author)
                        .pinned(false)
                        .createdAt(now.minusDays(5))
                        .updatedAt(now.minusDays(5))
                        .build()
        );
        newsArticleRepository.saveAll(starterNews);
    }

    private void ensureSocialDemoData() {
        String normalizedHandle = (ogHandle == null || ogHandle.isBlank()) ? "@guelmi27" : ogHandle.trim();
        if (!normalizedHandle.startsWith("@")) {
            normalizedHandle = "@" + normalizedHandle;
        }
        AppUser demoUser = appUserRepository.findByHandleIgnoreCase(normalizedHandle).orElse(null);
        if (demoUser == null) {
            return;
        }

        boolean socialFirstSeed = appUserRepository.findByHandleIgnoreCase("@lucia_edh").isEmpty();

        AppUser iker = ensureUser("@iker_mtg", "iker@canje.gg", 99.4, 64);
        AppUser lucia = ensureUser("@lucia_edh", "lucia@canje.gg", 99.9, 92);
        AppUser marcos = ensureUser("@marcos_modern", "marcos@canje.gg", 98.7, 41);
        AppUser sofia = ensureUser("@sofia_pauper", "sofia@canje.gg", 99.2, 29);

        List<Card> sampleCards = cardRepository.findPopularCards(24);
        if (sampleCards.size() < 6) {
            sampleCards = cardRepository.findAll();
        }
        if (sampleCards.isEmpty()) {
            return;
        }

        seedFriendCollectionAndDeck(iker, "Iker Commander", "Commander", sampleCards, 0, 7);
        seedFriendCollectionAndDeck(lucia, "Lucía High Power EDH", "Commander", sampleCards, 2, 10);
        seedFriendCollectionAndDeck(marcos, "Marcos Modern Brew", "Modern", sampleCards, 4, 6);
        seedFriendCollectionAndDeck(sofia, "Sofía Pauper", "Pauper", sampleCards, 1, 5);

        if (socialFirstSeed) {
            if (friendshipRepository.findAllBetween(demoUser, iker).isEmpty()) {
                friendshipRepository.save(new Friendship(demoUser, iker, "ACCEPTED"));
            }
            if (friendshipRepository.findAllBetween(demoUser, lucia).isEmpty()) {
                friendshipRepository.save(new Friendship(lucia, demoUser, "ACCEPTED"));
            }
            if (friendshipRepository.findAllBetween(demoUser, marcos).isEmpty()) {
                friendshipRepository.save(new Friendship(marcos, demoUser, "PENDING"));
            }

            if (directMessageRepository.findConversation(demoUser, iker).isEmpty()) {
                directMessageRepository.save(new DirectMessage(iker, demoUser, "¡Buenas! Acabo de subir mi carpeta nueva por si te interesa algún cambio."));
                directMessageRepository.save(new DirectMessage(demoUser, iker, "¡Genial! Ahora mismo miro tu colección en el ranking."));
            }
            if (directMessageRepository.findConversation(demoUser, lucia).isEmpty()) {
                directMessageRepository.save(new DirectMessage(lucia, demoUser, "Cuando quieras echamos una mesa de Commander con el mazo nuevo."));
            }
        }
    }

    private AppUser ensureUser(String handle, String email, double reputation, int shipments) {
        return appUserRepository.findByHandleIgnoreCase(handle).orElseGet(() -> {
            AppUser u = new AppUser(handle, email, passwordEncoder.encode("canje123"));
            u.setReputation(reputation);
            u.setShipmentsCount(shipments);
            return appUserRepository.save(u);
        });
    }

    private void seedFriendCollectionAndDeck(
            AppUser owner,
            String deckName,
            String format,
            List<Card> pool,
            int offset,
            int count) {
        if (!inventoryItemRepository.findByOwnerOrderByIdAsc(owner).isEmpty()) {
            return;
        }
        int total = Math.min(count, pool.size());
        Deck deck = deckRepository.findByOwnerOrderByIdAsc(owner).isEmpty()
                ? deckRepository.save(new Deck(owner, deckName, format))
                : null;
        for (int i = 0; i < total; i++) {
            Card c = pool.get((offset + i) % pool.size());
            int qty = (i % 3 == 0) ? 2 : 1;
            BigDecimal price = c.getPriceEur() != null ? c.getPriceEur() : new BigDecimal("2.50");
            inventoryItemRepository.save(new InventoryItem(owner, c, qty, i % 4 == 0 ? "EX" : "NM", price));
            if (deck != null && i < Math.min(4, total)) {
                deck.addCard(new DeckCard(deck, c, i == 0 && "Commander".equals(format) ? "Commander" : CAT_CREATURES, 1));
            }
        }
        if (deck != null) {
            deckRepository.save(deck);
        }
    }

    private Map<String, Card> seedCards() {
        Map<String, Card> map = new HashMap<>();
        if (cardRepository.count() > 0) {
            ensureSylvanTutor();
            for (Card card : cardRepository.findAll()) {
                map.put(card.getSlug(), card);
            }
            return map;
        }

        List<Card> seeded = List.of(
                buildCard("ring", "The One Ring", "LTR", "Mítica", 4.0, "4",
                        "Legendary Artifact", "modern,commander,legacy",
                        "Indestructible. Cuando El Anillo Único entre al campo de batalla, si lo lanzaste, ganas protección contra todo hasta tu próximo turno.",
                        "89.50", 14.2, false, "NM", "MadridSingles", "movers,commander"),
                buildCard("bow", "Orcish Bowmasters", "LTR", "Rara", 2.0, "1,B",
                        "Creature — Orc Archer", "modern,commander,legacy",
                        "Destello. Cuando entre y cada vez que un oponente robe una carta excepto la primera de su turno, hace 1 punto de daño y Enrola Orcos 1.",
                        "38.40", 9.8, false, "NM", "BarnaCards", "movers,commander"),
                buildCard("sheoldred", "Sheoldred, the Apocalypse", "DMU", "Mítica", 4.0, "2,B,B",
                        "Legendary Creature — Praetor", "standard,pioneer,modern,commander",
                        "Toque mortal. Siempre que robes una carta, ganas 2 vidas. Siempre que un oponente robe una carta, pierde 2 vidas.",
                        "64.50", 6.1, false, "NM", "BóvedaNorte", "movers,commander"),
                buildCard("fow", "Force of Will", "DMR", "Mítica", 5.0, "3,U,U",
                        "Instant", "commander,legacy",
                        "Puedes pagar 1 vida y exiliar una carta azul de tu mano en vez de pagar su coste de maná. Contrarresta el hechizo objetivo.",
                        "68.00", 4.5, false, "EX", "MadridSingles", "commander"),
                buildCard("rhystic", "Rhystic Study", "WOT", "Mítica", 3.0, "2,U",
                        "Enchantment", "commander",
                        "Siempre que un oponente lance un hechizo, puedes robar una carta a menos que ese jugador pague {1}.",
                        "46.90", 11.3, true, "NM", "ValenMTG", "movers,commander"),
                buildCard("frog", "Psychic Frog", "MH3", "Rara", 2.0, "U,B",
                        "Creature — Frog", "modern,commander,legacy",
                        "Descartar una carta: pon un contador +1/+1 sobre Psychic Frog. Siempre que haga daño de combate a un jugador, roba una carta.",
                        "16.80", 12.6, false, "NM", "BarnaCards", "movers,recent"),
                buildCard("phlage", "Phlage, Titan of Fire's Fury", "MH3", "Mítica", 3.0, "1,R,W",
                        "Legendary Creature — Elder Giant", "modern,commander",
                        "Cuando entre o ataque, hace 3 puntos de daño a cualquier objetivo y ganas 3 vidas. Escapar {R}{R}{W}{W}.",
                        "29.90", 8.4, true, "NM", "MadridSingles", "movers,recent"),
                buildCard("ocelot", "Ocelot Pride", "MH3", "Mítica", 1.0, "W",
                        "Creature — Cat", "modern,commander",
                        "Daña primero, vínculo vital. Al comienzo de tu paso final, si ganaste vidas este turno, crea una ficha Gato 1/1.",
                        "31.50", 7.2, false, "NM", "BóvedaNorte", "recent"),
                buildCard("fierce", "Fierce Guardianship", "CMM", "Rara", 3.0, "2,U",
                        "Instant", "commander",
                        "Si controlas un comandante, puedes lanzar este hechizo sin pagar su coste de maná. Contrarresta el hechizo que no sea de criatura objetivo.",
                        "34.90", 3.1, false, "NM", "ValenMTG", "commander,recent"),
                buildCard("manadrain", "Mana Drain", "OTP", "Mítica", 2.0, "U,U",
                        "Instant", "commander",
                        "Contrarresta el hechizo objetivo. Al comienzo de tu próxima fase principal agrega {C} igual a su valor de maná.",
                        "44.50", -1.8, true, "NM", "MadridSingles", "commander,recent"),
                buildCard("sentinel", "Esper Sentinel", "MH2", "Rara", 1.0, "W",
                        "Artifact Creature — Human Soldier", "modern,commander",
                        "Siempre que un oponente lance su primer hechizo que no sea de criatura cada turno, roba una carta a menos que pague {X}.",
                        "27.50", 2.9, false, "NM", "BarnaCards", "commander,recent"),
                buildCard("cyclonic", "Cyclonic Rift", "RVR", "Rara", 2.0, "1,U",
                        "Instant", "commander,modern",
                        "Regresa el permanente que no sea tierra objetivo que no controlas a la mano de su propietario. Sobrecarga {6}{U}.",
                        "32.80", -0.9, false, "EX", "BóvedaNorte", "commander"),
                buildCard("teferi", "Teferi, Time Raveler", "WAR", "Rara", 3.0, "1,W,U",
                        "Legendary Planeswalker — Teferi", "modern,commander",
                        "Cada oponente solo puede lanzar hechizos cuando pudiera lanzar un conjuro.",
                        "11.20", 1.5, false, "NM", "ValenMTG", "recent"),
                buildCard("solring", "Sol Ring", "CMM", "Infrecuente", 1.0, "1",
                        "Artifact", "commander",
                        "{T}: Agrega {C}{C}.",
                        "1.90", 0.4, false, "NM", "MadridSingles", "commander"),
                buildCard("polluted-delta", "Polluted Delta", "MH3", "Rara", 0.0, "",
                        "Land", "modern,commander,legacy",
                        "{T}, pagar 1 vida, sacrificar Polluted Delta: busca en tu biblioteca una carta de Isla o Pantano, ponla en el campo de batalla y luego baraja.",
                        "21.50", 2.4, false, "NM", "BarnaCards", "commander,recent"),
                buildCard("urzas-saga", "Urza's Saga", "MH2", "Rara", 0.0, "",
                        "Enchantment Land — Urza's Saga", "modern,commander,legacy",
                        "I: Urza's Saga gana \"{T}: Agrega {C}\". II: Crea una ficha Constructo 0/0. III: Busca en tu biblioteca una carta de artefacto con coste de maná {0} o {1}.",
                        "39.90", 5.2, false, "NM", "MadridSingles", "movers,commander"),
                buildSylvanTutor()
        );

        for (Card saved : cardRepository.saveAll(seeded)) {
            map.put(saved.getSlug(), saved);
        }
        return map;
    }

    private Card ensureSylvanTutor() {
        return cardRepository.findBySlug("sylvan-tutor")
                .orElseGet(() -> cardRepository.save(buildSylvanTutor()));
    }

    private Card buildSylvanTutor() {
        return buildCard("sylvan-tutor", "Sylvan Tutor", "DMR", "Mítica", 1.0, "G",
                "Sorcery", "commander,legacy",
                "Busca en tu biblioteca una carta de criatura, muéstrala, luego baraja y pon esa carta en la parte superior.",
                "42.00", 5.3, false, "NM", "BarnaCards", "commander,recent");
    }

    private Card buildCard(
            String slug,
            String name,
            String setCode,
            String rarity,
            double cmc,
            String manaCost,
            String typeLine,
            String formats,
            String oracleText,
            String priceEur,
            double trend7d,
            boolean foil,
            String conditionGrade,
            String seller,
            String tags) {
        Card card = new Card();
        card.setSlug(slug);
        card.setName(name);
        card.setSetCode(setCode.toUpperCase());
        card.setRarity(rarity);
        card.setCmc(cmc);
        card.setManaCost(manaCost);
        card.setTypeLine(typeLine);
        card.setFormats(formats);
        card.setOracleText(oracleText);
        card.setImageNormalUrl(scryfallImageUrl(name, setCode, "normal"));
        card.setImageSmallUrl(scryfallImageUrl(name, setCode, "small"));
        card.setPriceEur(new BigDecimal(priceEur));
        card.setTrend7d(trend7d);
        card.setFoil(foil);
        card.setConditionGrade(conditionGrade);
        card.setSeller(seller);
        card.setTags(tags);
        return card;
    }

    private String scryfallImageUrl(String cardName, String setCode, String version) {
        String encodedName = URLEncoder.encode(cardName, StandardCharsets.UTF_8).replace("+", "%20");
        String encodedSet = URLEncoder.encode(setCode.toLowerCase(), StandardCharsets.UTF_8);
        return "https://api.scryfall.com/cards/named?exact=" + encodedName
                + "&format=image&version=" + version
                + "&set=" + encodedSet;
    }

    private void seedDecks(AppUser owner, Map<String, Card> cards) {
        Deck esper = new Deck(owner, "Esper Control", "Commander");
        esper.addCard(new DeckCard(esper, cards.get("bow"), CAT_CREATURES, 1));
        esper.addCard(new DeckCard(esper, cards.get("sheoldred"), CAT_CREATURES, 1));
        esper.addCard(new DeckCard(esper, cards.get("sentinel"), CAT_CREATURES, 1));
        esper.addCard(new DeckCard(esper, cards.get("frog"), CAT_CREATURES, 1));
        esper.addCard(new DeckCard(esper, cards.get("fow"), CAT_SPELLS, 1));
        esper.addCard(new DeckCard(esper, cards.get("cyclonic"), CAT_SPELLS, 1));
        esper.addCard(new DeckCard(esper, cards.get("fierce"), CAT_SPELLS, 1));
        esper.addCard(new DeckCard(esper, cards.get("manadrain"), CAT_SPELLS, 1));
        esper.addCard(new DeckCard(esper, cards.get("ring"), CAT_ARTIFACTS_ENCHANTMENTS, 1));
        esper.addCard(new DeckCard(esper, cards.get("rhystic"), CAT_ARTIFACTS_ENCHANTMENTS, 1));
        esper.addCard(new DeckCard(esper, cards.get("solring"), CAT_ARTIFACTS_ENCHANTMENTS, 1));
        esper.addCard(new DeckCard(esper, cards.get("polluted-delta"), CAT_LANDS, 1));
        esper.addCard(new DeckCard(esper, cards.get("urzas-saga"), CAT_LANDS, 1));

        Deck boros = new Deck(owner, "Boros Energy", "Modern");
        boros.addCard(new DeckCard(boros, cards.get("ocelot"), CAT_CREATURES, 4));
        boros.addCard(new DeckCard(boros, cards.get("phlage"), CAT_CREATURES, 3));
        boros.addCard(new DeckCard(boros, cards.get("teferi"), CAT_SPELLS, 2));
        boros.addCard(new DeckCard(boros, cards.get("ring"), CAT_ARTIFACTS_ENCHANTMENTS, 4));
        boros.addCard(new DeckCard(boros, cards.get("urzas-saga"), CAT_LANDS, 4));

        Deck dimir = new Deck(owner, "Dimir Midrange", "Standard");
        dimir.addCard(new DeckCard(dimir, cards.get("sheoldred"), CAT_CREATURES, 4));
        dimir.addCard(new DeckCard(dimir, cards.get("frog"), CAT_CREATURES, 4));
        dimir.addCard(new DeckCard(dimir, cards.get("polluted-delta"), CAT_LANDS, 4));

        deckRepository.saveAll(List.of(esper, boros, dimir));
    }

    private BigDecimal seedInventory(AppUser owner, Map<String, Card> cards) {
        List<InventoryItem> items = List.of(
                new InventoryItem(owner, cards.get("ring"), 1, "NM", new BigDecimal("78.00")),
                new InventoryItem(owner, cards.get("fow"), 2, "EX", new BigDecimal("71.00")),
                new InventoryItem(owner, cards.get("sheoldred"), 1, "NM", new BigDecimal("55.00")),
                new InventoryItem(owner, cards.get("bow"), 2, "NM", new BigDecimal("32.00")),
                new InventoryItem(owner, cards.get("sentinel"), 3, "NM", new BigDecimal("24.00")),
                new InventoryItem(owner, cards.get("solring"), 4, "NM", new BigDecimal("1.50"))
        );
        inventoryItemRepository.saveAll(items);

        BigDecimal total = BigDecimal.ZERO;
        for (InventoryItem item : items) {
            BigDecimal market = item.getCard().getPriceEur() != null
                    ? item.getCard().getPriceEur()
                    : item.getUnitPrice();
            total = total.add(market.multiply(BigDecimal.valueOf(item.getQuantity())));
        }
        return total.setScale(2, RoundingMode.HALF_UP);
    }

    private void seedPortfolioSnapshots(AppUser owner, BigDecimal currentValue) {
        LocalDateTime now = LocalDateTime.now();
        String[] labels = {"15 Nov", "20 Nov", "25 Nov", "30 Nov", "05 Dic", "Hoy"};
        double[] ratios = {0.86, 0.89, 0.91, 0.95, 0.97, 1.00};
        int[] daysAgo = {25, 20, 15, 10, 5, 0};

        for (int i = 0; i < labels.length; i++) {
            BigDecimal value = currentValue
                    .multiply(BigDecimal.valueOf(ratios[i]))
                    .setScale(2, RoundingMode.HALF_UP);
            portfolioSnapshotRepository.save(
                    new PortfolioSnapshot(owner, labels[i], value, now.minusDays(daysAgo[i])));
        }
    }
}
