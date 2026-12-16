package com.canjemtg.service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.net.http.HttpRequest;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Service
public class GoogleTokenVerifier {

    public record GoogleProfile(String email, String name, String subject) {
    }

    private final String googleClientId;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public GoogleTokenVerifier(
            @Value("${app.auth.google-client-id:}") String googleClientId,
            ObjectMapper objectMapper) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public boolean isConfigured() {
        return !googleClientId.isEmpty();
    }

    public String getClientId() {
        return googleClientId;
    }

    public GoogleProfile verifyIdToken(String idToken) {
        if (!isConfigured()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "El inicio de sesión con Google no está configurado en este servidor");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Token de Google requerido");
        }

        try {
            String url = "https://oauth2.googleapis.com/tokeninfo?id_token="
                    + URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token de Google inválido o caducado");
            }

            JsonNode root = objectMapper.readTree(response.body());
            String aud = root.path("aud").asString("");
            if (!googleClientId.equals(aud)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "El token de Google no corresponde a esta aplicación");
            }

            String iss = root.path("iss").asString("");
            if (!"https://accounts.google.com".equals(iss) && !"accounts.google.com".equals(iss)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Emisor de token de Google no válido");
            }

            long exp = root.path("exp").asLong(0L);
            if (exp > 0 && Instant.now().getEpochSecond() >= exp) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "El token de Google ha caducado");
            }

            String emailVerified = root.path("email_verified").asString("false");
            if (!"true".equalsIgnoreCase(emailVerified)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tu correo de Google debe estar verificado");
            }

            String email = root.path("email").asString("").trim().toLowerCase();
            if (email.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google no devolvió un correo electrónico válido");
            }

            String name = root.path("name").asString(root.path("given_name").asString(""));
            String sub = root.path("sub").asString("");
            return new GoogleProfile(email, name, sub);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Error verificando token de Google: {}", ex.getMessage());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "No se pudo verificar el inicio de sesión con Google");
        }
    }
}
