package com.canjemtg.websocket;

import com.canjemtg.entity.AppUser;
import com.canjemtg.service.AuthService;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Configuration
@EnableWebSocket
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketConfigurer {

    private final SocialWebSocketHandler socialWebSocketHandler;
    private final AuthService authService;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(socialWebSocketHandler, "/ws/social")
                .addInterceptors(new TokenHandshakeInterceptor(authService))
                .setAllowedOriginPatterns("*");
    }

    private static final class TokenHandshakeInterceptor implements HandshakeInterceptor {

        private final AuthService authService;

        private TokenHandshakeInterceptor(AuthService authService) {
            this.authService = authService;
        }

        @Override
        public boolean beforeHandshake(
                ServerHttpRequest request,
                ServerHttpResponse response,
                WebSocketHandler wsHandler,
                Map<String, Object> attributes) {
            String token = extractToken(request);
            Optional<AppUser> userOpt = authService.resolveOptionalUser(token);
            if (userOpt.isEmpty()) {
                response.setStatusCode(HttpStatus.UNAUTHORIZED);
                return false;
            }
            AppUser user = userOpt.get();
            attributes.put(SocialWebSocketHandler.ATTR_USER_ID, user.getId());
            attributes.put(SocialWebSocketHandler.ATTR_USER_HANDLE, user.getHandle());
            return true;
        }

        @Override
        public void afterHandshake(
                ServerHttpRequest request,
                ServerHttpResponse response,
                WebSocketHandler wsHandler,
                Exception exception) {
            // no-op
        }

        private String extractToken(ServerHttpRequest request) {
            List<String> headerValues = request.getHeaders().get("X-Auth-Token");
            if (headerValues != null && !headerValues.isEmpty() && !headerValues.get(0).isBlank()) {
                return headerValues.get(0).trim();
            }
            URI uri = request.getURI();
            String query = uri.getRawQuery();
            if (query != null && !query.isBlank()) {
                for (String pair : query.split("&")) {
                    int eq = pair.indexOf('=');
                    if (eq > 0 && "token".equals(pair.substring(0, eq))) {
                        return URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8).trim();
                    }
                }
            }
            return null;
        }
    }
}
