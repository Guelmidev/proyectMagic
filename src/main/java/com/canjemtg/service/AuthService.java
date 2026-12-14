package com.canjemtg.service;

import com.canjemtg.dto.AuthDtos.AuthResponse;
import com.canjemtg.dto.AuthDtos.LoginRequest;
import com.canjemtg.dto.AuthDtos.MeResponse;
import com.canjemtg.dto.AuthDtos.RegisterRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Deck;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.DeckRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private static final String DEFAULT_DEMO_HANDLE = "@usuario_mtg";

    private final AppUserRepository appUserRepository;
    private final DeckRepository deckRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(
            AppUserRepository appUserRepository,
            DeckRepository deckRepository,
            PasswordEncoder passwordEncoder) {
        this.appUserRepository = appUserRepository;
        this.deckRepository = deckRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public AppUser resolveUser(String token) {
        if (token != null && !token.isBlank()) {
            Optional<AppUser> authenticated = appUserRepository.findByAuthToken(token.trim());
            if (authenticated.isPresent()) {
                return authenticated.get();
            }
        }
        return appUserRepository.findByHandleIgnoreCase(DEFAULT_DEMO_HANDLE)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "Usuario demo por defecto no encontrado"));
    }

    @Transactional(readOnly = true)
    public boolean isAuthenticated(String token) {
        if (token == null || token.isBlank()) {
            return false;
        }
        return appUserRepository.findByAuthToken(token.trim()).isPresent();
    }

    @Transactional(readOnly = true)
    public MeResponse getMe(String token) {
        boolean loggedIn = isAuthenticated(token);
        AppUser user = resolveUser(token);
        return new MeResponse(
                loggedIn,
                user.getHandle(),
                user.getEmail(),
                user.getReputation(),
                user.getShipmentsCount()
        );
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        String normalizedHandle = req.handle().trim();
        if (!normalizedHandle.startsWith("@")) {
            normalizedHandle = "@" + normalizedHandle;
        }
        String normalizedEmail = req.email().trim().toLowerCase();

        if (appUserRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una cuenta con ese correo electrónico");
        }
        if (appUserRepository.findByHandleIgnoreCase(normalizedHandle).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ese nombre de usuario ya está en uso");
        }

        AppUser user = new AppUser(normalizedHandle, normalizedEmail, passwordEncoder.encode(req.password()));
        user.setReputation(100.0);
        user.setShipmentsCount(0);
        user.setAuthToken(UUID.randomUUID().toString());
        AppUser savedUser = appUserRepository.save(user);

        deckRepository.save(new Deck(savedUser, "Mi Primer Mazo", "Commander"));

        return new AuthResponse(
                savedUser.getAuthToken(),
                savedUser.getHandle(),
                savedUser.getEmail(),
                savedUser.getReputation(),
                savedUser.getShipmentsCount()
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

        String token = UUID.randomUUID().toString();
        user.setAuthToken(token);
        AppUser savedUser = appUserRepository.save(user);

        return new AuthResponse(
                savedUser.getAuthToken(),
                savedUser.getHandle(),
                savedUser.getEmail(),
                savedUser.getReputation(),
                savedUser.getShipmentsCount()
        );
    }

    @Transactional
    public void logout(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        appUserRepository.findByAuthToken(token.trim()).ifPresent(user -> {
            user.setAuthToken(null);
            appUserRepository.save(user);
        });
    }
}
