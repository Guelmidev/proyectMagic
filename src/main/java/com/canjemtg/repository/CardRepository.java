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

    Optional<Card> findFirstByNameIgnoreCaseAndSetCodeIgnoreCase(String name, String setCode);

    Optional<Card> findFirstByNameIgnoreCase(String name);

    Optional<Card> findFirstByNameStartingWithIgnoreCase(String namePrefix);

    @Query(value = "SELECT * FROM cards WHERE price_eur >= 0.50 AND LOWER(type_line) <> 'plane' AND LOWER(type_line) NOT LIKE 'plane —%' AND LOWER(type_line) NOT LIKE 'phenomenon%' AND LOWER(type_line) NOT LIKE 'scheme%' AND LOWER(type_line) NOT LIKE 'ongoing scheme%' AND LOWER(type_line) NOT LIKE 'vanguard%' ORDER BY RAND() LIMIT :limit", nativeQuery = true)
    List<Card> findRandomPlayableCards(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE LOWER(type_line) <> 'plane' AND LOWER(type_line) NOT LIKE 'plane —%' AND LOWER(type_line) NOT LIKE 'phenomenon%' AND LOWER(type_line) NOT LIKE 'scheme%' AND LOWER(type_line) NOT LIKE 'ongoing scheme%' AND LOWER(type_line) NOT LIKE 'vanguard%' ORDER BY RAND() LIMIT :limit", nativeQuery = true)
    List<Card> findRandomCards(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE price_eur >= 0.50 AND LOWER(type_line) <> 'plane' AND LOWER(type_line) NOT LIKE 'plane —%' AND LOWER(type_line) NOT LIKE 'phenomenon%' AND LOWER(type_line) NOT LIKE 'scheme%' AND LOWER(type_line) NOT LIKE 'ongoing scheme%' AND LOWER(type_line) NOT LIKE 'vanguard%' ORDER BY CASE WHEN edhrec_rank IS NULL THEN 999999 ELSE edhrec_rank END ASC, price_eur DESC LIMIT :limit", nativeQuery = true)
    List<Card> findPopularCards(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE price_eur >= 1.00 AND LOWER(type_line) <> 'plane' AND LOWER(type_line) NOT LIKE 'plane —%' AND LOWER(type_line) NOT LIKE 'phenomenon%' AND LOWER(type_line) NOT LIKE 'scheme%' AND LOWER(type_line) NOT LIKE 'ongoing scheme%' AND LOWER(type_line) NOT LIKE 'vanguard%' ORDER BY trend7d DESC, CASE WHEN edhrec_rank IS NULL THEN 999999 ELSE edhrec_rank END ASC LIMIT :limit", nativeQuery = true)
    List<Card> findTopMovers(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE price_eur >= 0.50 AND price_eur <= 5.00 AND LOWER(type_line) <> 'plane' AND LOWER(type_line) NOT LIKE 'plane —%' AND LOWER(type_line) NOT LIKE 'phenomenon%' AND LOWER(type_line) NOT LIKE 'scheme%' AND LOWER(type_line) NOT LIKE 'ongoing scheme%' AND LOWER(type_line) NOT LIKE 'vanguard%' ORDER BY CASE WHEN edhrec_rank IS NULL THEN 999999 ELSE edhrec_rank END ASC, trend7d DESC LIMIT :limit", nativeQuery = true)
    List<Card> findBargainCards(@Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE LOWER(tags) LIKE :pattern ORDER BY CASE WHEN edhrec_rank IS NULL THEN 999999 ELSE edhrec_rank END ASC, price_eur DESC LIMIT :limit", nativeQuery = true)
    List<Card> findByTagLike(@Param("pattern") String pattern, @Param("limit") int limit);

    @Query(value = "SELECT * FROM cards WHERE LOWER(name) LIKE :pattern OR LOWER(set_code) LIKE :pattern OR LOWER(type_line) LIKE :pattern ORDER BY CASE WHEN edhrec_rank IS NULL THEN 999999 ELSE edhrec_rank END ASC, price_eur DESC LIMIT :limit", nativeQuery = true)
    List<Card> searchSimpleText(@Param("pattern") String pattern, @Param("limit") int limit);
}
