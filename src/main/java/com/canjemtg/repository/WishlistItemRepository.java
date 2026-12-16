package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Card;
import com.canjemtg.entity.WishlistItem;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WishlistItemRepository extends JpaRepository<WishlistItem, Long> {

    List<WishlistItem> findByOwner(AppUser owner);

    Optional<WishlistItem> findFirstByOwnerAndCardOrderByIdAsc(AppUser owner, Card card);

    boolean existsByOwnerAndCard(AppUser owner, Card card);
}
