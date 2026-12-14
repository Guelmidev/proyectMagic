package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.MarketOrder;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MarketOrderRepository extends JpaRepository<MarketOrder, Long> {

    List<MarketOrder> findByBuyerOrderByCreatedAtDesc(AppUser buyer);
}
