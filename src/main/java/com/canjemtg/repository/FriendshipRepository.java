package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.Friendship;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FriendshipRepository extends JpaRepository<Friendship, Long> {

    @Query("SELECT f FROM Friendship f WHERE f.requester = :user OR f.addressee = :user ORDER BY f.createdAt DESC")
    List<Friendship> findAllInvolving(@Param("user") AppUser user);

    @Query("SELECT f FROM Friendship f WHERE (f.requester = :a AND f.addressee = :b) OR (f.requester = :b AND f.addressee = :a)")
    Optional<Friendship> findBetween(@Param("a") AppUser a, @Param("b") AppUser b);
}
