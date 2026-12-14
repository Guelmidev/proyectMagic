package com.canjemtg.repository;

import com.canjemtg.entity.Card;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CardRepository extends JpaRepository<Card, Long> {

    Optional<Card> findBySlug(String slug);

    Optional<Card> findByScryfallId(String scryfallId);

    List<Card> findByScryfallIdIn(Collection<String> scryfallIds);

    Optional<Card> findByNameIgnoreCaseAndSetCodeIgnoreCase(String name, String setCode);

    Optional<Card> findByNameIgnoreCase(String name);
}
