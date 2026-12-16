package com.canjemtg.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank @Size(min = 2, max = 40) String handle,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 6, max = 100) String password) {
    }

    public record LoginRequest(
            @NotBlank String emailOrHandle,
            @NotBlank String password) {
    }

    public record AuthResponse(
            String token,
            String handle,
            String email,
            Double reputation,
            Integer shipmentsCount,
            String role) {
    }

    public record MeResponse(
            boolean loggedIn,
            String handle,
            String email,
            Double reputation,
            Integer shipmentsCount,
            String role) {
    }

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 6, max = 100) String newPassword) {
    }

    public record ForgotPasswordRequest(
            @NotBlank @Email String email) {
    }

    public record ResetPasswordRequest(
            @NotBlank String token,
            @NotBlank @Size(min = 6, max = 100) String newPassword) {
    }

    public record MessageResponse(
            String message) {
    }

    public record GoogleLoginRequest(
            @NotBlank String credential) {
    }

    public record AuthConfigResponse(
            boolean googleEnabled,
            String googleClientId) {
    }
}
