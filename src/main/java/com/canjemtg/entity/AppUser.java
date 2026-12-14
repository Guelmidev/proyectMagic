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

    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    public AppUser(String handle, String email, String passwordHash) {
        this.handle = handle;
        this.email = email;
        this.passwordHash = passwordHash;
        this.reputation = 99.8;
        this.shipmentsCount = 128;
        this.createdAt = LocalDateTime.now();
    }
}
