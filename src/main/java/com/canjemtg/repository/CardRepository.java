package com.canjemtg.repository;

import com.canjemtg.entity.Card;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CardRepository extends JpaRepository<Card, Long> {

    Optional<Card> findBySlug(String slug);

    Optional<Card> findByScryfallId(String scryfallId);

    List<Card> findByScryfallIdIn(Collection<String> scryfallIds);

    Optional<Card> findByNameIgnoreCaseAndSetCodeIgnoreCase(String name, String setCode);

    Optional<Card> findByNameIgnoreCase(String name);

    @Query(value = "SELECT * FROM cards WHERE price_eur >= 0.50 ORDER BY RAND() LIMIT :limit", nativeQuery = true)
    List<Card> findRandomPlayableCards(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards ORDER BY RAND() LIMIT :limit", nativeQuery = true)
    List<Card> findRandomCards(@Param("limit") int limit);
}
