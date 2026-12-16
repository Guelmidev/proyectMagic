package com.canjemtg.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "app_users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String handle;

    @Column(unique = true, nullable = false)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Builder.Default
    private Double reputation = 99.8;

    @Builder.Default
    private Integer shipmentsCount = 128;

    @Column(unique = true, nullable = true)
    private String authToken;

    private LocalDateTime authTokenExpiresAt;

    @Builder.Default
    @Column(length = 20)
    private String role = "USER";

    @Builder.Default
    private Boolean active = true;

    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    public AppUser(String handle, String email, String passwordHash) {
        this.handle = handle;
        this.email = email;
        this.passwordHash = passwordHash;
        this.reputation = 99.8;
        this.shipmentsCount = 128;
        this.role = "USER";
        this.active = true;
        this.createdAt = LocalDateTime.now();
    }

    public String getEffectiveRole() {
        return (this.role == null || this.role.isBlank()) ? "USER" : this.role.trim().toUpperCase();
    }

    public boolean isAdmin() {
        return "ADMIN".equalsIgnoreCase(this.role);
    }

    public boolean isActiveAccount() {
        return !Boolean.FALSE.equals(this.active);
    }
}
