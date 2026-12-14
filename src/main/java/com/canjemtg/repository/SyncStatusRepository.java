package com.canjemtg.repository;

import com.canjemtg.entity.SyncStatus;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SyncStatusRepository extends JpaRepository<SyncStatus, Long> {
}
