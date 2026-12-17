package com.canjemtg.service;

import com.canjemtg.dto.DeckDtos.DeckDto;
import com.canjemtg.dto.SocialDtos.DirectMessageDto;
import com.canjemtg.dto.SocialDtos.FriendCollectionItemDto;
import com.canjemtg.dto.SocialDtos.FriendCollectionResponse;
import com.canjemtg.dto.SocialDtos.FriendDecksResponse;
import com.canjemtg.dto.SocialDtos.FriendSummaryDto;
import com.canjemtg.dto.SocialDtos.SocialOverviewDto;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.DeckCard;
import com.canjemtg.entity.DirectMessage;
import com.canjemtg.entity.Friendship;
import com.canjemtg.entity.InventoryItem;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.DirectMessageRepository;
import com.canjemtg.repository.FriendshipRepository;
import com.canjemtg.repository.InventoryItemRepository;
import com.canjemtg.websocket.SocialWebSocketHandler;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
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
public class SocialService {

    private final AuthService authService;
    private final AppUserRepository appUserRepository;
    private final FriendshipRepository friendshipRepository;
    private final DirectMessageRepository directMessageRepository;
    private final InventoryItemRepository inventoryItemRepository;
    private final DeckRepository deckRepository;
    private final DeckService deckService;
    private final SocialWebSocketHandler socialWebSocketHandler;

    @Transactional(readOnly = true)
    public SocialOverviewDto getOverview(String token) {
        AppUser me = authService.resolveUser(token);
        List<Friendship> all = friendshipRepository.findAllInvolving(me);

        List<FriendSummaryDto> friends = new ArrayList<>();
        List<FriendSummaryDto> incoming = new ArrayList<>();
        List<FriendSummaryDto> outgoing = new ArrayList<>();

        for (Friendship f : all) {
            boolean iAmRequester = f.getRequester().getId().equals(me.getId());
            AppUser other = iAmRequester ? f.getAddressee() : f.getRequester();
            if ("ACCEPTED".equalsIgnoreCase(f.getStatus())) {
                friends.add(buildSummary(other, "ACCEPTED", f.getId(), false));
            } else if ("PENDING".equalsIgnoreCase(f.getStatus())) {
                if (iAmRequester) {
                    outgoing.add(buildSummary(other, "PENDING_OUT", f.getId(), false));
                } else {
                    incoming.add(buildSummary(other, "PENDING_IN", f.getId(), false));
                }
            }
        }

        friends.sort(Comparator.comparing(FriendSummaryDto::handle, String.CASE_INSENSITIVE_ORDER));

        List<FriendSummaryDto> ranking = new ArrayList<>();
        ranking.add(buildSummary(me, "ME", null, true));
        ranking.addAll(friends);
        ranking.sort(Comparator.comparing(FriendSummaryDto::collectionValueEur).reversed()
                .thenComparing(FriendSummaryDto::totalCopies, Comparator.reverseOrder())
                .thenComparing(FriendSummaryDto::handle, String.CASE_INSENSITIVE_ORDER));

        return new SocialOverviewDto(friends, incoming, outgoing, ranking);
    }

    @Transactional(readOnly = true)
    public List<FriendSummaryDto> searchUsers(String query, String token) {
        AppUser me = authService.resolveUser(token);
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);

        Map<Long, Friendship> byOtherId = new HashMap<>();
        for (Friendship f : friendshipRepository.findAllInvolving(me)) {
            AppUser other = f.getRequester().getId().equals(me.getId()) ? f.getAddressee() : f.getRequester();
            byOtherId.put(other.getId(), f);
        }

        return appUserRepository.findAll().stream()
                .filter(u -> !u.getId().equals(me.getId()))
                .filter(u -> needle.isEmpty()
                        || (u.getHandle() != null && u.getHandle().toLowerCase(Locale.ROOT).contains(needle))
                        || (u.getEmail() != null && u.getEmail().equalsIgnoreCase(needle)))
                .limit(20)
                .map(u -> {
                    Friendship f = byOtherId.get(u.getId());
                    String status = "NONE";
                    Long fId = null;
                    if (f != null) {
                        fId = f.getId();
                        if ("ACCEPTED".equalsIgnoreCase(f.getStatus())) {
                            status = "ACCEPTED";
                        } else if (f.getRequester().getId().equals(me.getId())) {
                            status = "PENDING_OUT";
                        } else {
                            status = "PENDING_IN";
                        }
                    }
                    return buildSummary(u, status, fId, false);
                })
                .toList();
    }

    @Transactional
    public SocialOverviewDto sendFriendRequest(String handleOrEmail, String token) {
        if (handleOrEmail == null || handleOrEmail.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica el @handle o correo del usuario");
        }
        AppUser me = authService.resolveUser(token);
        String clean = handleOrEmail.trim();
        String withAt = clean.startsWith("@") ? clean : "@" + clean;

        AppUser target = appUserRepository.findByHandleIgnoreCase(clean)
                .or(() -> appUserRepository.findByHandleIgnoreCase(withAt))
                .or(() -> appUserRepository.findByEmailIgnoreCase(clean))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado: " + clean));

        if (target.getId().equals(me.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No puedes enviarte una solicitud a ti mismo");
        }

        List<Friendship> between = friendshipRepository.findAllBetween(me, target);
        Optional<Friendship> existingOpt = between.stream()
                .filter(f -> "ACCEPTED".equalsIgnoreCase(f.getStatus()))
                .findFirst()
                .or(() -> between.stream().findFirst());
        if (existingOpt.isPresent()) {
            Friendship existing = existingOpt.get();
            if ("ACCEPTED".equalsIgnoreCase(existing.getStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, target.getHandle() + " ya está en tu lista de amigos");
            }
            if (existing.getAddressee().getId().equals(me.getId())) {
                existing.setStatus("ACCEPTED");
                friendshipRepository.save(existing);
                return getOverview(token);
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya tienes una solicitud pendiente con " + target.getHandle());
        }

        Friendship saved = friendshipRepository.save(new Friendship(me, target, "PENDING"));
        socialWebSocketHandler.pushSocialUpdate(target.getId(), "friend_request", Map.of(
                "friendshipId", saved.getId(),
                "fromUserId", me.getId(),
                "fromHandle", me.getHandle()
        ));
        return getOverview(token);
    }

    @Transactional
    public SocialOverviewDto acceptRequest(Long friendshipId, String token) {
        AppUser me = authService.resolveUser(token);
        Friendship f = friendshipRepository.findById(friendshipId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Solicitud no encontrada"));
        if (!f.getAddressee().getId().equals(me.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo el destinatario puede aceptar la solicitud");
        }
        f.setStatus("ACCEPTED");
        friendshipRepository.save(f);
        socialWebSocketHandler.pushSocialUpdate(f.getRequester().getId(), "friend_accepted", Map.of(
                "friendshipId", f.getId(),
                "fromUserId", me.getId(),
                "fromHandle", me.getHandle()
        ));
        return getOverview(token);
    }

    @Transactional
    public SocialOverviewDto removeFriendship(Long friendshipId, String token) {
        AppUser me = authService.resolveUser(token);
        Friendship f = friendshipRepository.findById(friendshipId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relación no encontrada"));
        if (!f.getRequester().getId().equals(me.getId()) && !f.getAddressee().getId().equals(me.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permiso para modificar esta relación");
        }
        Long otherId = f.getRequester().getId().equals(me.getId())
                ? f.getAddressee().getId()
                : f.getRequester().getId();
        friendshipRepository.delete(f);
        socialWebSocketHandler.pushSocialUpdate(otherId, "friend_removed");
        return getOverview(token);
    }

    @Transactional
    public List<DirectMessageDto> getConversation(Long friendUserId, String token) {
        AppUser me = authService.resolveUser(token);
        AppUser friend = resolveAcceptedFriend(me, friendUserId);
        directMessageRepository.markReadFromSender(me, friend);
        return directMessageRepository.findConversation(me, friend).stream()
                .map(m -> toMessageDto(m, me))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DirectMessageDto> getUnreadMessages(String token) {
        AppUser me = authService.resolveUser(token);
        return directMessageRepository.findUnreadForRecipient(me).stream()
                .limit(50)
                .map(m -> toMessageDto(m, me))
                .toList();
    }

    @Transactional
    public void markMessageRead(Long messageId, String token) {
        AppUser me = authService.resolveUser(token);
        directMessageRepository.markMessageRead(messageId, me);
    }

    @Transactional
    public void markAllMessagesRead(String token) {
        AppUser me = authService.resolveUser(token);
        directMessageRepository.markAllReadForRecipient(me);
    }

    @Transactional
    public DirectMessageDto sendMessage(Long friendUserId, String content, String token) {
        if (content == null || content.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El mensaje no puede estar vacío");
        }
        AppUser me = authService.resolveUser(token);
        AppUser friend = resolveAcceptedFriend(me, friendUserId);
        String trimmed = content.trim();
        if (trimmed.length() > 1000) {
            trimmed = trimmed.substring(0, 1000);
        }
        DirectMessage saved = directMessageRepository.save(new DirectMessage(me, friend, trimmed));
        socialWebSocketHandler.pushDirectMessage(friend.getId(), toMessageDto(saved, friend));
        return toMessageDto(saved, me);
    }

    @Transactional(readOnly = true)
    public FriendCollectionResponse getFriendCollection(Long targetUserId, String token) {
        AppUser me = authService.resolveUser(token);
        AppUser target;
        String relStatus;
        Long fId = null;
        boolean isMe = false;

        if (me.getId().equals(targetUserId)) {
            target = me;
            relStatus = "ME";
            isMe = true;
        } else {
            target = resolveAcceptedFriend(me, targetUserId);
            relStatus = "ACCEPTED";
            fId = friendshipRepository.findAllBetween(me, target).stream()
                    .filter(f -> "ACCEPTED".equalsIgnoreCase(f.getStatus()))
                    .findFirst()
                    .map(Friendship::getId)
                    .orElse(null);
        }

        Map<Long, Set<String>> decksByCardId = new HashMap<>();
        for (Deck deck : deckRepository.findByOwnerOrderByIdAsc(target)) {
            if (deck.getCards() == null) continue;
            for (DeckCard dc : deck.getCards()) {
                if (dc.getCard() != null && dc.getCard().getId() != null) {
                    decksByCardId.computeIfAbsent(dc.getCard().getId(), ignored -> new LinkedHashSet<>())
                            .add(deck.getName());
                }
            }
        }

        List<FriendCollectionItemDto> items = new ArrayList<>();
        for (InventoryItem inv : inventoryItemRepository.findByOwnerOrderByIdAsc(target)) {
            Card c = inv.getCard();
            if (c == null) continue;
            int qty = inv.getQuantity() != null ? inv.getQuantity() : 0;
            if (qty <= 0) continue;
            BigDecimal unitPrice = c.getPriceEur() != null ? c.getPriceEur() : BigDecimal.ZERO;
            BigDecimal totalVal = unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
            List<String> usedDecks = new ArrayList<>(decksByCardId.getOrDefault(c.getId(), Set.of()));

            items.add(new FriendCollectionItemDto(
                    c.getId(),
                    c.getName(),
                    c.getSetCode(),
                    c.getRarity(),
                    c.getCmc() != null ? c.getCmc() : 0.0,
                    CardMapper.splitCsv(c.getManaCost()),
                    c.getTypeLine(),
                    c.getImageNormalUrl(),
                    c.getImageSmallUrl(),
                    qty,
                    inv.getConditionGrade() != null ? inv.getConditionGrade() : "NM",
                    unitPrice.setScale(2, RoundingMode.HALF_UP),
                    totalVal,
                    usedDecks,
                    usedDecks.size()
            ));
        }

        items.sort(Comparator.comparing(FriendCollectionItemDto::totalValueEur).reversed()
                .thenComparing(FriendCollectionItemDto::name, String.CASE_INSENSITIVE_ORDER));

        FriendSummaryDto summary = buildSummary(target, relStatus, fId, isMe);
        return new FriendCollectionResponse(summary, items);
    }

    @Transactional(readOnly = true)
    public FriendDecksResponse getFriendDecks(Long targetUserId, String token) {
        AppUser me = authService.resolveUser(token);
        AppUser target;
        String relStatus;
        Long fId = null;
        boolean isMe = false;

        if (me.getId().equals(targetUserId)) {
            target = me;
            relStatus = "ME";
            isMe = true;
        } else {
            target = resolveAcceptedFriend(me, targetUserId);
            relStatus = "ACCEPTED";
            fId = friendshipRepository.findAllBetween(me, target).stream()
                    .filter(f -> "ACCEPTED".equalsIgnoreCase(f.getStatus()))
                    .findFirst()
                    .map(Friendship::getId)
                    .orElse(null);
        }

        List<DeckDto> decks = deckService.listDecksForUser(target);
        FriendSummaryDto summary = buildSummary(target, relStatus, fId, isMe);
        return new FriendDecksResponse(summary, decks);
    }

    private AppUser resolveAcceptedFriend(AppUser me, Long friendUserId) {
        AppUser target = appUserRepository.findById(friendUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        List<Friendship> between = friendshipRepository.findAllBetween(me, target);
        Friendship f = between.stream()
                .filter(rel -> "ACCEPTED".equalsIgnoreCase(rel.getStatus()))
                .findFirst()
                .or(() -> between.stream().findFirst())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Debes ser amigo de " + target.getHandle() + " para acceder"));
        if (!"ACCEPTED".equalsIgnoreCase(f.getStatus())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "La solicitud de amistad con " + target.getHandle() + " aún no ha sido aceptada");
        }
        return target;
    }

    private FriendSummaryDto buildSummary(AppUser user, String relationStatus, Long friendshipId, boolean isMe) {
        boolean canViewPrivateStats = isMe || "ACCEPTED".equalsIgnoreCase(relationStatus);
        if (!canViewPrivateStats) {
            return new FriendSummaryDto(
                    user.getId(),
                    user.getHandle(),
                    user.getReputation() != null ? user.getReputation() : 99.0,
                    user.getShipmentsCount() != null ? user.getShipmentsCount() : 0,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    0,
                    0,
                    0,
                    relationStatus,
                    friendshipId,
                    false
            );
        }

        List<InventoryItem> invItems = inventoryItemRepository.findByOwnerOrderByIdAsc(user);
        BigDecimal totalValue = BigDecimal.ZERO;
        int totalCopies = 0;
        Set<Long> uniqueIds = new LinkedHashSet<>();

        for (InventoryItem item : invItems) {
            if (item.getCard() == null || item.getQuantity() == null || item.getQuantity() <= 0) continue;
            BigDecimal price = item.getCard().getPriceEur() != null ? item.getCard().getPriceEur() : BigDecimal.ZERO;
            totalValue = totalValue.add(price.multiply(BigDecimal.valueOf(item.getQuantity())));
            totalCopies += item.getQuantity();
            uniqueIds.add(item.getCard().getId());
        }

        int decksCount = deckRepository.findByOwnerOrderByIdAsc(user).size();
        return new FriendSummaryDto(
                user.getId(),
                user.getHandle(),
                user.getReputation() != null ? user.getReputation() : 99.0,
                user.getShipmentsCount() != null ? user.getShipmentsCount() : 0,
                totalValue.setScale(2, RoundingMode.HALF_UP),
                totalCopies,
                uniqueIds.size(),
                decksCount,
                relationStatus,
                friendshipId,
                isMe
        );
    }

    private DirectMessageDto toMessageDto(DirectMessage m, AppUser me) {
        return new DirectMessageDto(
                m.getId(),
                m.getSender().getId(),
                m.getSender().getHandle(),
                m.getRecipient().getId(),
                m.getRecipient().getHandle(),
                m.getContent(),
                m.getCreatedAt(),
                m.getSender().getId().equals(me.getId())
        );
    }
}
