package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.CartItem;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CartItemRepository extends JpaRepository<CartItem, Long> {

    List<CartItem> findByOwnerOrderByIdAsc(AppUser owner);

    Optional<CartItem> findByOwnerAndCardAndSeller(AppUser owner, Card card, String seller);

    Optional<CartItem> findFirstByOwnerAndCardAndSellerAndConditionGradeOrderByIdAsc(
            AppUser owner, Card card, String seller, String conditionGrade);

    Optional<CartItem> findByIdAndOwner(Long id, AppUser owner);

    void deleteByOwner(AppUser owner);
}
