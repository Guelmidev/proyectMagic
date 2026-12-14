package com.canjemtg.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "trade_items")
public class TradeItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "trade_proposal_id", nullable = false)
    private TradeProposal tradeProposal;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "card_id", nullable = false)
    private Card card;

    @Column(nullable = false)
    private String side;

    private String conditionGrade;

    @Column(precision = 10, scale = 2)
    private BigDecimal priceEur;

    public TradeItem() {
    }

    public TradeItem(TradeProposal tradeProposal, Card card, String side, String conditionGrade, BigDecimal priceEur) {
        this.tradeProposal = tradeProposal;
        this.card = card;
        this.side = side;
        this.conditionGrade = conditionGrade;
        this.priceEur = priceEur;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public TradeProposal getTradeProposal() {
        return tradeProposal;
    }

    public void setTradeProposal(TradeProposal tradeProposal) {
        this.tradeProposal = tradeProposal;
    }

    public Card getCard() {
        return card;
    }

    public void setCard(Card card) {
        this.card = card;
    }

    public String getSide() {
        return side;
    }

    public void setSide(String side) {
        this.side = side;
    }

    public String getConditionGrade() {
        return conditionGrade;
    }

    public void setConditionGrade(String conditionGrade) {
        this.conditionGrade = conditionGrade;
    }

    public BigDecimal getPriceEur() {
        return priceEur;
    }

    public void setPriceEur(BigDecimal priceEur) {
        this.priceEur = priceEur;
    }
}
