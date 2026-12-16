package com.canjemtg.service;

import com.canjemtg.dto.AuthDtos.AuthConfigResponse;
import com.canjemtg.dto.AuthDtos.AuthResponse;
import com.canjemtg.dto.AuthDtos.ChangePasswordRequest;
import com.canjemtg.dto.AuthDtos.ForgotPasswordRequest;
import com.canjemtg.dto.AuthDtos.GoogleLoginRequest;
import com.canjemtg.dto.AuthDtos.LoginRequest;
import com.canjemtg.dto.AuthDtos.MeResponse;
import com.canjemtg.dto.AuthDtos.MessageResponse;
import com.canjemtg.dto.AuthDtos.RegisterRequest;
import com.canjemtg.dto.AuthDtos.ResetPasswordRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Deck;
import com.canjemtg.entity.PasswordResetToken;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.PasswordResetTokenRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final int TOKEN_TTL_DAYS = 14;
    private static final int RESET_TOKEN_TTL_MINUTES = 30;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final AppUserRepository appUserRepository;
    private final DeckRepository deckRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final GoogleTokenVerifier googleTokenVerifier;

    @Transactional(readOnly = true)
    public Optional<AppUser> resolveOptionalUser(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        String hashed = hashToken(token.trim());
        Optional<AppUser> found = appUserRepository.findByAuthToken(hashed);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        AppUser user = found.get();
        if (!user.isActiveAccount()) {
            return Optional.empty();
        }
        if (user.getAuthTokenExpiresAt() != null && user.getAuthTokenExpiresAt().isBefore(LocalDateTime.now())) {
            return Optional.empty();
        }
        return Optional.of(user);
    }

    @Transactional(readOnly = true)
    public AppUser requireUser(String token) {
        return resolveOptionalUser(token)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Debes iniciar sesión para acceder a esta función"));
    }

    @Transactional(readOnly = true)
    public AppUser requireAdmin(String token) {
        AppUser user = requireUser(token);
        if (!user.isAdmin()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Se requieren permisos de administrador");
        }
        return user;
    }

    @Transactional(readOnly = true)
    public AppUser resolveUser(String token) {
        return requireUser(token);
    }

    @Transactional(readOnly = true)
    public boolean isAuthenticated(String token) {
        return resolveOptionalUser(token).isPresent();
    }

    @Transactional(readOnly = true)
    public MeResponse getMe(String token) {
        return resolveOptionalUser(token)
                .map(user -> new MeResponse(
                        true,
                        user.getHandle(),
                        user.getEmail(),
                        user.getReputation(),
                        user.getShipmentsCount(),
                        user.getEffectiveRole()))
                .orElseGet(() -> new MeResponse(
                        false,
                        "@invitado",
                        "",
                        null,
                        0,
                        "GUEST"));
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String normalizedHandle = req.handle().trim().replaceAll("\\s+", "");
        if (!normalizedHandle.startsWith("@")) {
            normalizedHandle = "@" + normalizedHandle;
        }
        if (!normalizedHandle.matches("^@[A-Za-z0-9._-]{2,39}$")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El usuario solo puede contener letras, números, puntos, guiones y guion bajo (2-39 caracteres)");
        }
        String normalizedEmail = req.email().trim().toLowerCase();

        if (appUserRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una cuenta con ese correo electrónico");
        }
        if (appUserRepository.findByHandleIgnoreCase(normalizedHandle).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ese nombre de usuario ya está en uso");
        }

        String rawToken = generateRawToken();
        AppUser user = new AppUser(normalizedHandle, normalizedEmail, passwordEncoder.encode(req.password()));
        user.setReputation(100.0);
        user.setShipmentsCount(0);
        user.setRole("USER");
        user.setActive(true);
        user.setAuthToken(hashToken(rawToken));
        user.setAuthTokenExpiresAt(LocalDateTime.now().plusDays(TOKEN_TTL_DAYS));
        AppUser savedUser = appUserRepository.save(user);

        deckRepository.save(new Deck(savedUser, "Mi Primer Mazo", "Commander"));

        return new AuthResponse(
                rawToken,
                savedUser.getHandle(),
                savedUser.getEmail(),
                savedUser.getReputation(),
                savedUser.getShipmentsCount(),
                savedUser.getEffectiveRole()
        );
    }

    @Transactional
    public AuthResponse login(LoginRequest req) {
        String identifier = req.emailOrHandle().trim();
        Optional<AppUser> userOpt = appUserRepository.findByEmailIgnoreCase(identifier);
        if (userOpt.isEmpty()) {
            userOpt = appUserRepository.findByHandleIgnoreCase(identifier);
        }
        if (userOpt.isEmpty() && !identifier.startsWith("@")) {
            userOpt = appUserRepository.findByHandleIgnoreCase("@" + identifier);
        }

        AppUser user = userOpt.orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales incorrectas"));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales incorrectas");
        }

        if (!user.isActiveAccount()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Esta cuenta ha sido desactivada por un administrador");
        }

        String rawToken = generateRawToken();
        user.setAuthToken(hashToken(rawToken));
        user.setAuthTokenExpiresAt(LocalDateTime.now().plusDays(TOKEN_TTL_DAYS));
        AppUser savedUser = appUserRepository.save(user);

        return new AuthResponse(
                rawToken,
                savedUser.getHandle(),
                savedUser.getEmail(),
                savedUser.getReputation(),
                savedUser.getShipmentsCount(),
                savedUser.getEffectiveRole()
        );
    }

    @Transactional
    public AuthResponse changePassword(String token, ChangePasswordRequest req) {
        AppUser user = requireUser(token);
        if (!passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La contraseña actual no es correcta");
        }
        if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La nueva contraseña debe ser distinta a la actual");
        }

        String rawToken = generateRawToken();
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setAuthToken(hashToken(rawToken));
        user.setAuthTokenExpiresAt(LocalDateTime.now().plusDays(TOKEN_TTL_DAYS));
        AppUser saved = appUserRepository.save(user);
        emailService.sendPasswordChangedConfirmation(saved.getEmail(), saved.getHandle());

        return new AuthResponse(
                rawToken,
                saved.getHandle(),
                saved.getEmail(),
                saved.getReputation(),
                saved.getShipmentsCount(),
                saved.getEffectiveRole()
        );
    }

    @Transactional(readOnly = true)
    public AuthConfigResponse getAuthConfig() {
        boolean enabled = googleTokenVerifier.isConfigured();
        return new AuthConfigResponse(enabled, enabled ? googleTokenVerifier.getClientId() : "");
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleLoginRequest req) {
        GoogleTokenVerifier.GoogleProfile profile = googleTokenVerifier.verifyIdToken(req.credential());
        Optional<AppUser> existingOpt = appUserRepository.findByEmailIgnoreCase(profile.email());

        AppUser user;
        if (existingOpt.isPresent()) {
            user = existingOpt.get();
            if (!user.isActiveAccount()) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Esta cuenta ha sido desactivada por un administrador");
            }
        } else {
            String handle = generateUniqueHandle(profile.email(), profile.name());
            String randomSecret = generateRawToken();
            user = new AppUser(handle, profile.email(), passwordEncoder.encode(randomSecret));
            user.setReputation(100.0);
            user.setShipmentsCount(0);
            user.setRole("USER");
            user.setActive(true);
            user = appUserRepository.save(user);
            deckRepository.save(new Deck(user, "Mi Primer Mazo", "Commander"));
        }

        String rawToken = generateRawToken();
        user.setAuthToken(hashToken(rawToken));
        user.setAuthTokenExpiresAt(LocalDateTime.now().plusDays(TOKEN_TTL_DAYS));
        AppUser saved = appUserRepository.save(user);

        return new AuthResponse(
                rawToken,
                saved.getHandle(),
                saved.getEmail(),
                saved.getReputation(),
                saved.getShipmentsCount(),
                saved.getEffectiveRole()
        );
    }

    private String generateUniqueHandle(String email, String name) {
        String rawBase = (email != null && email.contains("@"))
                ? email.substring(0, email.indexOf('@'))
                : (name != null ? name : "jugador");
        String cleaned = rawBase.toLowerCase()
                .replaceAll("[^a-z0-9._-]", "_")
                .replaceAll("_+", "_")
                .replaceAll("^[_.-]+|[_.-]+$", "");
        if (cleaned.length() < 2) {
            cleaned = "jugador";
        }
        if (cleaned.length() > 30) {
            cleaned = cleaned.substring(0, 30);
        }

        String candidate = "@" + cleaned;
        int suffix = 1;
        while (appUserRepository.findByHandleIgnoreCase(candidate).isPresent()) {
            suffix++;
            candidate = "@" + cleaned + suffix;
        }
        return candidate;
    }

    @Transactional
    public void logout(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        appUserRepository.findByAuthToken(hashToken(token.trim())).ifPresent(user -> {
            user.setAuthToken(null);
            user.setAuthTokenExpiresAt(null);
            appUserRepository.save(user);
        });
    }

    @Transactional
    public MessageResponse requestPasswordReset(ForgotPasswordRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        Optional<AppUser> userOpt = appUserRepository.findByEmailIgnoreCase(normalizedEmail);
        if (userOpt.isPresent() && userOpt.get().isActiveAccount()) {
            AppUser user = userOpt.get();
            passwordResetTokenRepository.deleteByUser(user);
            String rawToken = generateRawToken();
            PasswordResetToken resetToken = PasswordResetToken.builder()
                    .user(user)
                    .tokenHash(hashToken(rawToken))
                    .expiresAt(LocalDateTime.now().plusMinutes(RESET_TOKEN_TTL_MINUTES))
                    .used(false)
                    .build();
            passwordResetTokenRepository.save(resetToken);
            emailService.sendPasswordResetEmail(user.getEmail(), user.getHandle(), rawToken);
        }
        return new MessageResponse(
                "Si existe una cuenta con ese correo, te hemos enviado instrucciones de recuperación (válidas 30 minutos).");
    }

    @Transactional
    public AuthResponse resetPassword(ResetPasswordRequest req) {
        String raw = req.token().trim();
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(hashToken(raw))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "El código de recuperación no es válido o ya fue usado"));

        if (resetToken.isUsed() || resetToken.isExpired()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El código de recuperación ha caducado o ya fue utilizado");
        }

        AppUser user = resetToken.getUser();
        if (!user.isActiveAccount()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Esta cuenta ha sido desactivada por un administrador");
        }

        resetToken.setUsed(true);
        passwordResetTokenRepository.save(resetToken);

        String newSessionToken = generateRawToken();
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setAuthToken(hashToken(newSessionToken));
        user.setAuthTokenExpiresAt(LocalDateTime.now().plusDays(TOKEN_TTL_DAYS));
        AppUser saved = appUserRepository.save(user);
        emailService.sendPasswordChangedConfirmation(saved.getEmail(), saved.getHandle());

        return new AuthResponse(
                newSessionToken,
                saved.getHandle(),
                saved.getEmail(),
                saved.getReputation(),
                saved.getShipmentsCount(),
                saved.getEffectiveRole()
        );
    }

    private String generateRawToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm not available", ex);
        }
    }
}
