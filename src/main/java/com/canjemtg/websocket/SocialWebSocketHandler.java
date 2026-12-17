package com.canjemtg.websocket;

import com.canjemtg.dto.SocialDtos.DirectMessageDto;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Friendship;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.FriendshipRepository;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class SocialWebSocketHandler extends TextWebSocketHandler {

    public static final String ATTR_USER_ID = "wsUserId";
    public static final String ATTR_USER_HANDLE = "wsUserHandle";

    private final ObjectMapper objectMapper;
    private final AppUserRepository appUserRepository;
    private final FriendshipRepository friendshipRepository;

    private final Map<Long, Set<WebSocketSession>> sessionsByUser = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        Long userId = (Long) session.getAttributes().get(ATTR_USER_ID);
        if (userId == null) {
            closeQuietly(session, CloseStatus.NOT_ACCEPTABLE);
            return;
        }
        Set<WebSocketSession> userSessions = sessionsByUser.computeIfAbsent(userId, k -> ConcurrentHashMap.newKeySet());
        boolean wasOffline = userSessions.isEmpty();
        userSessions.add(session);

        List<Long> friendIds = findAcceptedFriendIds(userId);
        List<Long> onlineFriends = new ArrayList<>();
        for (Long fid : friendIds) {
            if (isUserOnline(fid)) {
                onlineFriends.add(fid);
            }
        }
        sendJson(session, Map.of(
                "type", "presence_snapshot",
                "onlineUserIds", onlineFriends
        ));

        if (wasOffline) {
            for (Long fid : friendIds) {
                sendToUser(fid, Map.of(
                        "type", "presence",
                        "userId", userId,
                        "online", true
                ));
            }
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        Long userId = (Long) session.getAttributes().get(ATTR_USER_ID);
        String handle = (String) session.getAttributes().get(ATTR_USER_HANDLE);
        if (userId == null || message == null || message.getPayload() == null) {
            return;
        }
        try {
            JsonNode root = objectMapper.readTree(message.getPayload());
            String type = root.path("type").asString("");
            if ("ping".equals(type)) {
                sendJson(session, Map.of("type", "pong"));
            } else if ("typing".equals(type)) {
                long toUserId = root.path("toUserId").asLong(-1L);
                boolean typing = root.path("typing").asBoolean(false);
                if (toUserId > 0 && findAcceptedFriendIds(userId).contains(toUserId)) {
                    sendToUser(toUserId, Map.of(
                            "type", "typing",
                            "fromUserId", userId,
                            "fromHandle", handle != null ? handle : "",
                            "typing", typing
                    ));
                }
            }
        } catch (Exception ex) {
            log.debug("Ignorando mensaje WebSocket malformado: {}", ex.getMessage());
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Long userId = (Long) session.getAttributes().get(ATTR_USER_ID);
        if (userId == null) {
            return;
        }
        Set<WebSocketSession> userSessions = sessionsByUser.get(userId);
        if (userSessions != null) {
            userSessions.remove(session);
            if (userSessions.isEmpty()) {
                sessionsByUser.remove(userId);
                for (Long fid : findAcceptedFriendIds(userId)) {
                    sendToUser(fid, Map.of(
                            "type", "presence",
                            "userId", userId,
                            "online", false
                    ));
                }
            }
        }
    }

    public boolean isUserOnline(Long userId) {
        Set<WebSocketSession> set = sessionsByUser.get(userId);
        return set != null && set.stream().anyMatch(WebSocketSession::isOpen);
    }

    public void pushDirectMessage(Long recipientUserId, DirectMessageDto dtoForRecipient) {
        if (recipientUserId == null || dtoForRecipient == null) {
            return;
        }
        sendToUser(recipientUserId, Map.of(
                "type", "chat_message",
                "message", dtoForRecipient
        ));
    }

    public void pushSocialUpdate(Long targetUserId, String event) {
        pushSocialUpdate(targetUserId, event, Map.of());
    }

    public void pushSocialUpdate(Long targetUserId, String event, Map<String, Object> extra) {
        if (targetUserId == null) {
            return;
        }
        Map<String, Object> payload = new java.util.LinkedHashMap<>();
        payload.put("type", "social_update");
        payload.put("event", event != null ? event : "refresh");
        if (extra != null && !extra.isEmpty()) {
            payload.putAll(extra);
        }
        sendToUser(targetUserId, payload);
    }

    public void pushTradeUpdate(Long targetUserId, Map<String, Object> tradePayload) {
        if (targetUserId == null || tradePayload == null) {
            return;
        }
        Map<String, Object> payload = new java.util.LinkedHashMap<>();
        payload.put("type", "trade_update");
        payload.putAll(tradePayload);
        sendToUser(targetUserId, payload);
    }

    private void sendToUser(Long userId, Object payload) {
        Set<WebSocketSession> userSessions = sessionsByUser.get(userId);
        if (userSessions == null || userSessions.isEmpty()) {
            return;
        }
        for (WebSocketSession s : new ArrayList<>(userSessions)) {
            if (!s.isOpen()) {
                userSessions.remove(s);
                continue;
            }
            if (!sendJson(s, payload)) {
                userSessions.remove(s);
                closeQuietly(s, CloseStatus.SESSION_NOT_RELIABLE);
            }
        }
    }

    private boolean sendJson(WebSocketSession session, Object payload) {
        if (session == null || !session.isOpen()) {
            return false;
        }
        try {
            String json = objectMapper.writeValueAsString(payload);
            synchronized (session) {
                if (session.isOpen()) {
                    session.sendMessage(new TextMessage(json));
                    return true;
                }
            }
            return false;
        } catch (Exception ex) {
            log.debug("No se pudo enviar evento WebSocket: {}", ex.getMessage());
            return false;
        }
    }

    private List<Long> findAcceptedFriendIds(Long userId) {
        AppUser user = appUserRepository.findById(userId).orElse(null);
        if (user == null) {
            return List.of();
        }
        List<Long> ids = new ArrayList<>();
        for (Friendship f : friendshipRepository.findAllInvolving(user)) {
            if (!"ACCEPTED".equalsIgnoreCase(f.getStatus())) {
                continue;
            }
            Long otherId = f.getRequester().getId().equals(userId)
                    ? f.getAddressee().getId()
                    : f.getRequester().getId();
            ids.add(otherId);
        }
        return ids;
    }

    private void closeQuietly(WebSocketSession session, CloseStatus status) {
        try {
            session.close(status);
        } catch (IOException ignored) {
            // ignore
        }
    }
}
