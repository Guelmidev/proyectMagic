package com.canjemtg.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Service
public class EmailService {

    private final String resendApiKey;
    private final String brevoApiKey;
    private final String mailFrom;
    private final String publicUrl;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public EmailService(
            @Value("${app.mail.resend-api-key:}") String resendApiKey,
            @Value("${app.mail.brevo-api-key:}") String brevoApiKey,
            @Value("${app.mail.from:CANJE MTG <onboarding@resend.dev>}") String mailFrom,
            @Value("${app.public-url:}") String publicUrl,
            ObjectMapper objectMapper) {
        this.resendApiKey = resendApiKey != null ? resendApiKey.trim() : "";
        this.brevoApiKey = brevoApiKey != null ? brevoApiKey.trim() : "";
        this.mailFrom = mailFrom != null && !mailFrom.isBlank() ? mailFrom.trim() : "CANJE MTG <onboarding@resend.dev>";
        this.publicUrl = publicUrl != null ? publicUrl.trim().replaceAll("/+$", "") : "";
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public boolean sendPasswordResetEmail(String toEmail, String handle, String rawToken) {
        String resetLink = publicUrl.isEmpty()
                ? "http://localhost:8080/#reset-password/" + rawToken
                : publicUrl + "/#reset-password/" + rawToken;

        String subject = "Recuperar contraseña · CANJE MTG";
        String html = """
                <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#111413;color:#e5e7eb;border-radius:8px;">
                  <h2 style="margin:0 0 12px;color:#34d399;">CANJE · MTG</h2>
                  <p>Hola <strong>%s</strong>,</p>
                  <p>Hemos recibido una solicitud para restablecer tu contraseña. Este código caduca en <strong>30 minutos</strong>.</p>
                  %s
                  <p style="margin:16px 0 6px;font-size:12px;color:#9ca3af;">Código de recuperación (cópialo en la web si prefieres):</p>
                  <div style="padding:12px;background:#1f2421;border-radius:6px;font-family:monospace;font-size:14px;word-break:break-all;color:#f3f4f6;">%s</div>
                  <p style="margin-top:18px;font-size:12px;color:#9ca3af;">Si no solicitaste este cambio, puedes ignorar este correo.</p>
                </div>
                """.formatted(
                escapeHtml(handle),
                publicUrl.isEmpty()
                        ? ""
                        : "<p style=\"margin:18px 0;\"><a href=\"" + escapeHtml(resetLink)
                          + "\" style=\"display:inline-block;padding:10px 18px;background:#10b981;color:#052e16;text-decoration:none;border-radius:6px;font-weight:700;\">Restablecer contraseña</a></p>",
                escapeHtml(rawToken)
        );

        if (!resendApiKey.isEmpty()) {
            return sendViaResend(toEmail, subject, html);
        }
        if (!brevoApiKey.isEmpty()) {
            return sendViaBrevo(toEmail, subject, html);
        }

        log.info("[MAIL-DEV] Recuperación de contraseña para {} ({}): enlace={} | código={}",
                handle, toEmail, resetLink, rawToken);
        return false;
    }

    public boolean sendPasswordChangedConfirmation(String toEmail, String handle) {
        String subject = "Tu contraseña ha sido actualizada · CANJE MTG";
        String html = """
                <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#111413;color:#e5e7eb;border-radius:8px;">
                  <h2 style="margin:0 0 12px;color:#34d399;">CANJE · MTG</h2>
                  <p>Hola <strong>%s</strong>,</p>
                  <p>Te confirmamos que la contraseña de tu cuenta en <strong>CANJE · MTG</strong> se ha actualizado correctamente.</p>
                  <p style="margin-top:16px;font-size:12px;color:#9ca3af;">Si no realizaste este cambio, restablece tu contraseña de inmediato o contacta con el administrador.</p>
                </div>
                """.formatted(escapeHtml(handle));

        if (!resendApiKey.isEmpty()) {
            return sendViaResend(toEmail, subject, html);
        }
        if (!brevoApiKey.isEmpty()) {
            return sendViaBrevo(toEmail, subject, html);
        }

        log.info("[MAIL-DEV] Confirmación de cambio de contraseña para {} ({})", handle, toEmail);
        return false;
    }

    private boolean sendViaResend(String toEmail, String subject, String html) {
        try {
            String json = objectMapper.writeValueAsString(Map.of(
                    "from", mailFrom,
                    "to", List.of(toEmail),
                    "subject", subject,
                    "html", html
            ));
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.resend.com/emails"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + resendApiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("Correo de recuperación enviado vía Resend a {}", toEmail);
                return true;
            }
            log.warn("Resend devolvió HTTP {}: {}", response.statusCode(), response.body());
            return false;
        } catch (Exception ex) {
            log.warn("Error enviando correo vía Resend: {}", ex.getMessage());
            return false;
        }
    }

    private boolean sendViaBrevo(String toEmail, String subject, String html) {
        try {
            String senderEmail = mailFrom;
            String senderName = "CANJE MTG";
            int lt = mailFrom.indexOf('<');
            int gt = mailFrom.indexOf('>');
            if (lt >= 0 && gt > lt) {
                senderName = mailFrom.substring(0, lt).trim();
                senderEmail = mailFrom.substring(lt + 1, gt).trim();
            }
            String json = objectMapper.writeValueAsString(Map.of(
                    "sender", Map.of("name", senderName, "email", senderEmail),
                    "to", List.of(Map.of("email", toEmail)),
                    "subject", subject,
                    "htmlContent", html
            ));
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.brevo.com/v3/smtp/email"))
                    .timeout(Duration.ofSeconds(15))
                    .header("api-key", brevoApiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("Correo de recuperación enviado vía Brevo a {}", toEmail);
                return true;
            }
            log.warn("Brevo devolvió HTTP {}: {}", response.statusCode(), response.body());
            return false;
        } catch (Exception ex) {
            log.warn("Error enviando correo vía Brevo: {}", ex.getMessage());
            return false;
        }
    }

    private String escapeHtml(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
