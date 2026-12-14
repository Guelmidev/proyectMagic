package com.canjemtg.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank String handle,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 4) String password) {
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
            Integer shipmentsCount) {
    }

    public record MeResponse(
            boolean loggedIn,
            String handle,
            String email,
            Double reputation,
            Integer shipmentsCount) {
    }
}
