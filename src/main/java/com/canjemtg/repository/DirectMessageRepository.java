package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.DirectMessage;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DirectMessageRepository extends JpaRepository<DirectMessage, Long> {

    @Query("SELECT m FROM DirectMessage m WHERE (m.sender = :a AND m.recipient = :b) OR (m.sender = :b AND m.recipient = :a) ORDER BY m.createdAt ASC, m.id ASC")
    List<DirectMessage> findConversation(@Param("a") AppUser a, @Param("b") AppUser b);
}
