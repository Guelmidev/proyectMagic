package com.canjemtg.service;

import com.canjemtg.dto.AdminDtos.AdminOverviewDto;
import com.canjemtg.dto.AdminDtos.AdminStatsDto;
import com.canjemtg.dto.AdminDtos.AdminUserDto;
import com.canjemtg.entity.AppUser;
import com.canjemtg.repository.AppUserRepository;
import com.canjemtg.repository.CardRepository;
import com.canjemtg.repository.DeckRepository;
import com.canjemtg.repository.MarketOrderRepository;
import com.canjemtg.repository.NewsArticleRepository;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final AuthService authService;
    private final AppUserRepository appUserRepository;
    private final CardRepository cardRepository;
    private final DeckRepository deckRepository;
    private final MarketOrderRepository marketOrderRepository;
    private final NewsArticleRepository newsArticleRepository;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public AdminOverviewDto getOverview(String token) {
        AppUser currentAdmin = authService.requireAdmin(token);
        List<AppUser> allUsers = appUserRepository.findAllByOrderByIdAsc();

        long adminCount = allUsers.stream().filter(AppUser::isAdmin).count();
        long blockedCount = allUsers.stream().filter(u -> !u.isActiveAccount()).count();

        AdminStatsDto stats = new AdminStatsDto(
                allUsers.size(),
                adminCount,
                blockedCount,
                cardRepository.count(),
                deckRepository.count(),
                marketOrderRepository.count(),
                newsArticleRepository.count()
        );

        List<AdminUserDto> users = allUsers.stream()
                .map(u -> toUserDto(u, currentAdmin.getId()))
                .toList();

        return new AdminOverviewDto(stats, users);
    }

    @Transactional
    public AdminUserDto updateUserRole(String token, Long userId, String rawRole) {
        AppUser currentAdmin = authService.requireAdmin(token);
        String nextRole = rawRole == null ? "" : rawRole.trim().toUpperCase(Locale.ROOT);
        if (!"ADMIN".equals(nextRole) && !"USER".equals(nextRole)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rol inválido. Usa ADMIN o USER");
        }

        AppUser target = appUserRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        if (target.getId().equals(currentAdmin.getId()) && !"ADMIN".equals(nextRole)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No puedes quitarte el rol de administrador a ti mismo");
        }

        if (target.isAdmin() && "USER".equals(nextRole)) {
            long activeAdmins = appUserRepository.findAll().stream()
                    .filter(u -> u.isAdmin() && u.isActiveAccount())
                    .count();
            if (activeAdmins <= 1) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Debe existir al menos un administrador activo en la plataforma");
            }
        }

        target.setRole(nextRole);
        AppUser saved = appUserRepository.save(target);
        return toUserDto(saved, currentAdmin.getId());
    }

    @Transactional
    public AdminUserDto updateUserStatus(String token, Long userId, boolean active) {
        AppUser currentAdmin = authService.requireAdmin(token);
        AppUser target = appUserRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        if (target.getId().equals(currentAdmin.getId()) && !active) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No puedes bloquear tu propia cuenta de administrador");
        }

        target.setActive(active);
        if (!active) {
            target.setAuthToken(null);
            target.setAuthTokenExpiresAt(null);
        }
        AppUser saved = appUserRepository.save(target);
        return toUserDto(saved, currentAdmin.getId());
    }

    @Transactional
    public void resetUserPassword(String token, Long userId, String newPassword) {
        authService.requireAdmin(token);
        AppUser target = appUserRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        target.setPasswordHash(passwordEncoder.encode(newPassword));
        target.setAuthToken(null);
        target.setAuthTokenExpiresAt(null);
        appUserRepository.save(target);
    }

    private AdminUserDto toUserDto(AppUser user, Long currentAdminId) {
        long decksCount = deckRepository.findByOwnerOrderByIdAsc(user).size();
        return new AdminUserDto(
                user.getId(),
                user.getHandle(),
                user.getEmail(),
                user.getEffectiveRole(),
                user.isActiveAccount(),
                user.getReputation(),
                user.getShipmentsCount(),
                decksCount,
                user.getCreatedAt(),
                user.getId().equals(currentAdminId)
        );
    }
}
