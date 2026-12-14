package com.canjemtg.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "trade_proposals")
public class TradeProposal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "proposer_id", nullable = false)
    private AppUser proposer;

    @Column(nullable = false)
    private String partnerHandle;

    @Column(nullable = false)
    private String status = "PENDIENTE";

    @Column(precision = 10, scale = 2)
    private BigDecimal myTotal;

    @Column(precision = 10, scale = 2)
    private BigDecimal theirTotal;

    private LocalDateTime createdAt = LocalDateTime.now();

    @OneToMany(mappedBy = "tradeProposal", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<TradeItem> items = new ArrayList<>();

    public TradeProposal() {
    }

    public void addItem(TradeItem item) {
        item.setTradeProposal(this);
        this.items.add(item);
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public AppUser getProposer() {
        return proposer;
    }

    public void setProposer(AppUser proposer) {
        this.proposer = proposer;
    }

    public String getPartnerHandle() {
        return partnerHandle;
    }

    public void setPartnerHandle(String partnerHandle) {
        this.partnerHandle = partnerHandle;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public BigDecimal getMyTotal() {
        return myTotal;
    }

    public void setMyTotal(BigDecimal myTotal) {
        this.myTotal = myTotal;
    }

    public BigDecimal getTheirTotal() {
        return theirTotal;
    }

    public void setTheirTotal(BigDecimal theirTotal) {
        this.theirTotal = theirTotal;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<TradeItem> getItems() {
        return items;
    }

    public void setItems(List<TradeItem> items) {
        this.items = items;
    }
}
