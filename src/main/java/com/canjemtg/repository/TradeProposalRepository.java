package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.TradeProposal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TradeProposalRepository extends JpaRepository<TradeProposal, Long> {

    List<TradeProposal> findByProposerOrderByCreatedAtDesc(AppUser proposer);

    List<TradeProposal> findByProposerOrPartnerHandleIgnoreCaseOrderByCreatedAtDesc(AppUser proposer, String partnerHandle);

    Optional<TradeProposal> findByIdAndProposer(Long id, AppUser proposer);
}
