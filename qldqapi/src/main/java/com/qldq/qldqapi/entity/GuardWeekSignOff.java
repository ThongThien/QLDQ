package com.qldq.qldqapi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "guard_week_sign_offs", uniqueConstraints =
        @UniqueConstraint(name = "uk_guard_week_sign_off_week", columnNames = "week_start_date"))
public class GuardWeekSignOff extends AuditableEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "week_start_date", nullable = false)
    private LocalDate weekStartDate;

    @Column(name = "week_end_date", nullable = false)
    private LocalDate weekEndDate;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "signed_by_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_guard_week_sign_off_signed_by"))
    private UserAccount signedBy;

    @Column(name = "signed_at", nullable = false, columnDefinition = "timestamptz")
    private Instant signedAt;

    @Column(name = "data_hash", nullable = false, length = 64)
    private String dataHash;

    @Column(length = 500)
    private String note;
}
