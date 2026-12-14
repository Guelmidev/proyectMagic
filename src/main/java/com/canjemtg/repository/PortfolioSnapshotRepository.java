package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.PortfolioSnapshot;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PortfolioSnapshotRepository extends JpaRepository<PortfolioSnapshot, Long> {

    List<PortfolioSnapshot> findByOwnerOrderByRecordedAtAsc(AppUser owner);
}
