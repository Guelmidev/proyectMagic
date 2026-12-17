package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.DirectMessage;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DirectMessageRepository extends JpaRepository<DirectMessage, Long> {

    @Query("SELECT m FROM DirectMessage m WHERE (m.sender = :a AND m.recipient = :b) OR (m.sender = :b AND m.recipient = :a) ORDER BY m.createdAt ASC, m.id ASC")
    List<DirectMessage> findConversation(@Param("a") AppUser a, @Param("b") AppUser b);

    @Query("SELECT m FROM DirectMessage m WHERE m.recipient = :recipient AND (m.readByRecipient IS NULL OR m.readByRecipient = false) ORDER BY m.createdAt DESC, m.id DESC")
    List<DirectMessage> findUnreadForRecipient(@Param("recipient") AppUser recipient);

    @Modifying
    @Query("UPDATE DirectMessage m SET m.readByRecipient = true WHERE m.recipient = :recipient AND m.sender = :sender AND (m.readByRecipient IS NULL OR m.readByRecipient = false)")
    int markReadFromSender(@Param("recipient") AppUser recipient, @Param("sender") AppUser sender);

    @Modifying
    @Query("UPDATE DirectMessage m SET m.readByRecipient = true WHERE m.recipient = :recipient AND (m.readByRecipient IS NULL OR m.readByRecipient = false)")
    int markAllReadForRecipient(@Param("recipient") AppUser recipient);

    @Modifying
    @Query("UPDATE DirectMessage m SET m.readByRecipient = true WHERE m.id = :id AND m.recipient = :recipient")
    int markMessageRead(@Param("id") Long id, @Param("recipient") AppUser recipient);
}
