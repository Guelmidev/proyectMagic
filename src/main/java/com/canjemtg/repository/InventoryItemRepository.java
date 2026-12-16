package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.InventoryItem;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InventoryItemRepository extends JpaRepository<InventoryItem, Long> {

    List<InventoryItem> findByOwnerOrderByIdAsc(AppUser owner);

    Optional<InventoryItem> findFirstByOwnerAndCardAndConditionGradeOrderByIdAsc(
            AppUser owner, Card card, String conditionGrade);

    Optional<InventoryItem> findByIdAndOwner(Long id, AppUser owner);
}
