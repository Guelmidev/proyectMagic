package com.canjemtg.service;

import com.canjemtg.dto.AuthDtos.AuthResponse;
import com.canjemtg.dto.AuthDtos.ChangePasswordRequest;
import com.canjemtg.dto.AuthDtos.LoginRequest;
import com.canjemtg.dto.AuthDtos.MeResponse;
import com.canjemtg.dto.AuthDtos.RegisterRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Deck;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.DeckRepository;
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
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final AppUserRepository appUserRepository;
    private final DeckRepository deckRepository;
    private final PasswordEncoder passwordEncoder;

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

        return new AuthResponse(
                rawToken,
                saved.getHandle(),
                saved.getEmail(),
                saved.getReputation(),
                saved.getShipmentsCount(),
                saved.getEffectiveRole()
        );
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
