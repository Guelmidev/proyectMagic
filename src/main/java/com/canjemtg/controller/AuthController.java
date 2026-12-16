package com.canjemtg.controller;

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
import com.canjemtg.service.AuthRateLimiter;
import com.canjemtg.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Autenticación", description = "Gestión de sesión, registro e inicio de sesión")
public class AuthController {

    private final AuthService authService;
    private final AuthRateLimiter authRateLimiter;

    @GetMapping("/config")
    @Operation(summary = "Obtener configuración pública de métodos de autenticación (Google Sign-In)")
    public AuthConfigResponse config() {
        return authService.getAuthConfig();
    }

    @GetMapping("/me")
    @Operation(summary = "Obtener perfil de la sesión actual")
    public MeResponse me(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return authService.getMe(token);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registrar una nueva cuenta de usuario")
    public AuthResponse register(@Valid @RequestBody RegisterRequest req, HttpServletRequest request) {
        authRateLimiter.checkRegister(extractClientIp(request));
        return authService.register(req);
    }

    @PostMapping("/login")
    @Operation(summary = "Iniciar sesión con correo o handle")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletRequest request) {
        authRateLimiter.checkLogin(extractClientIp(request));
        return authService.login(req);
    }

    @PostMapping("/google")
    @Operation(summary = "Iniciar sesión o registrarse con Google Identity Services")
    public AuthResponse googleLogin(@Valid @RequestBody GoogleLoginRequest req, HttpServletRequest request) {
        authRateLimiter.checkLogin(extractClientIp(request));
        return authService.loginWithGoogle(req);
    }

    @PostMapping("/change-password")
    @Operation(summary = "Cambiar la contraseña de la cuenta autenticada")
    public AuthResponse changePassword(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @Valid @RequestBody ChangePasswordRequest req) {
        return authService.changePassword(token, req);
    }

    @PostMapping("/logout")
    @Operation(summary = "Cerrar la sesión actual")
    public ResponseEntity<Void> logout(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        authService.logout(token);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Solicitar recuperación de contraseña por correo")
    public MessageResponse forgotPassword(@Valid @RequestBody ForgotPasswordRequest req, HttpServletRequest request) {
        authRateLimiter.checkPasswordReset(extractClientIp(request));
        return authService.requestPasswordReset(req);
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Restablecer contraseña usando el token temporal")
    public AuthResponse resetPassword(@Valid @RequestBody ResetPasswordRequest req, HttpServletRequest request) {
        authRateLimiter.checkPasswordReset(extractClientIp(request));
        return authService.resetPassword(req);
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
