package com.canjemtg.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "sync_status")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SyncStatus {

    @Id
    private Long id;

    private String bulkType;

    private String status;

    private String scryfallUpdatedAt;

    private LocalDateTime lastSyncedAt;

    @Builder.Default
    private Integer processedCards = 0;

    @Builder.Default
    private Integer totalCardsInDb = 0;

    @Column(length = 500)
    private String lastError;
}
