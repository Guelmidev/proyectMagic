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
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "trade_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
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

    @Builder.Default
    private Integer quantity = 1;

    public TradeItem(TradeProposal tradeProposal, Card card, String side, String conditionGrade, BigDecimal priceEur) {
        this(tradeProposal, card, side, conditionGrade, priceEur, 1);
    }

    public TradeItem(
            TradeProposal tradeProposal,
            Card card,
            String side,
            String conditionGrade,
            BigDecimal priceEur,
            int quantity) {
        this.tradeProposal = tradeProposal;
        this.card = card;
        this.side = side;
        this.conditionGrade = conditionGrade;
        this.priceEur = priceEur;
        this.quantity = Math.max(1, quantity);
    }

    public int getEffectiveQuantity() {
        return quantity != null && quantity > 0 ? quantity : 1;
    }
}
