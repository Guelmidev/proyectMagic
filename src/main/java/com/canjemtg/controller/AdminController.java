package com.canjemtg.controller;

import com.canjemtg.dto.AdminDtos.AdminOverviewDto;
import com.canjemtg.dto.AdminDtos.AdminResetPasswordRequest;
import com.canjemtg.dto.AdminDtos.AdminUserDto;
import com.canjemtg.dto.AdminDtos.UpdateUserRoleRequest;
import com.canjemtg.dto.AdminDtos.UpdateUserStatusRequest;
import com.canjemtg.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@Tag(name = "Administración", description = "Panel de control de usuarios y plataforma (solo Admin)")
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/overview")
    @Operation(summary = "Obtener resumen de la plataforma y listado de usuarios")
    public AdminOverviewDto overview(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return adminService.getOverview(token);
    }

    @PatchMapping("/users/{userId}/role")
    @Operation(summary = "Ascender o revocar el rol de administrador de un usuario")
    public AdminUserDto updateRole(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateUserRoleRequest req) {
        return adminService.updateUserRole(token, userId, req.role());
    }

    @PatchMapping("/users/{userId}/status")
    @Operation(summary = "Bloquear o desbloquear una cuenta de usuario")
    public AdminUserDto updateStatus(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateUserStatusRequest req) {
        return adminService.updateUserStatus(token, userId, Boolean.TRUE.equals(req.active()));
    }

    @PatchMapping("/users/{userId}/password")
    @Operation(summary = "Restablecer la contraseña de un usuario (solo Admin)")
    public ResponseEntity<Void> resetPassword(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long userId,
            @Valid @RequestBody AdminResetPasswordRequest req) {
        adminService.resetUserPassword(token, userId, req.newPassword());
        return ResponseEntity.noContent().build();
    }
}
