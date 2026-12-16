package com.canjemtg.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "cards", indexes = {
    @Index(name = "idx_card_name", columnList = "name"),
    @Index(name = "idx_card_set", columnList = "setCode"),
    @Index(name = "idx_card_price", columnList = "priceEur"),
    @Index(name = "idx_card_edhrec", columnList = "edhrec_rank"),
    @Index(name = "idx_card_trend", columnList = "trend7d")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Card {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = true)
    private String scryfallId;

    @Column(unique = true, nullable = false)
    private String slug;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String setCode;

    @Column(nullable = false)
    private String rarity;

    @Builder.Default
    @Column(nullable = false)
    private Double cmc = 0.0;

    private String manaCost;

    @Column(nullable = false)
    private String typeLine;

    private String formats;

    @Column(length = 2000)
    private String oracleText;

    @Column(length = 500)
    private String imageNormalUrl;

    @Column(length = 500)
    private String imageSmallUrl;

    @Column(precision = 10, scale = 2, nullable = false)
    private BigDecimal priceEur;

    @Builder.Default
    private Double trend7d = 0.0;

    @Builder.Default
    private Boolean foil = false;

    @Builder.Default
    private String conditionGrade = "NM";

    @Builder.Default
    private String seller = "MadridSingles";

    private String tags;

    @Column(name = "edhrec_rank")
    private Integer edhrecRank;
}
