package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Deck;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DeckRepository extends JpaRepository<Deck, Long> {

    List<Deck> findByOwnerOrderByIdAsc(AppUser owner);

    Optional<Deck> findByIdAndOwner(Long id, AppUser owner);
}
