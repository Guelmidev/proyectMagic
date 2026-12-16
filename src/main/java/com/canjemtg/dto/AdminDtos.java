package com.canjemtg.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record AdminStatsDto(
            long totalUsers,
            long adminCount,
            long blockedCount,
            long totalCards,
            long totalDecks,
            long totalOrders,
            long totalNews) {
    }

    public record AdminUserDto(
            Long id,
            String handle,
            String email,
            String role,
            boolean active,
            Double reputation,
            Integer shipmentsCount,
            long decksCount,
            LocalDateTime createdAt,
            boolean currentUser) {
    }

    public record AdminOverviewDto(
            AdminStatsDto stats,
            List<AdminUserDto> users) {
    }

    public record UpdateUserRoleRequest(
            @NotBlank String role) {
    }

    public record UpdateUserStatusRequest(
            @NotNull Boolean active) {
    }

    public record AdminResetPasswordRequest(
            @NotBlank @Size(min = 6, max = 100) String newPassword) {
    }
}
