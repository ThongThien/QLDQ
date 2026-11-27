package com.qldq.qldqapi.entity;

import com.qldq.qldqapi.entity.enums.LeaveRequestStatus;
import jakarta.persistence.*;
import jakarta.validation.constraints.AssertTrue;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.OffsetDateTime;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "leave_requests", indexes = {
        @Index(name = "idx_leave_requests_soldier_departure", columnList = "soldier_id,departure_at"),
        @Index(name = "idx_leave_requests_status_departure", columnList = "status,departure_at")
})
public class LeaveRequest extends AuditableEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "soldier_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_leave_requests_soldier"))
    private UserAccount soldier;

    @Column(nullable = false, length = 1000)
    private String reason;

    @Column(name = "departure_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime departureAt;

    @Column(name = "return_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime returnAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LeaveRequestStatus status = LeaveRequestStatus.PENDING;

    @Column(name = "decision_reason", length = 1000)
    private String decisionReason;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by_id", foreignKey = @ForeignKey(name = "fk_leave_requests_reviewer"))
    private UserAccount reviewedBy;

    @Column(name = "reviewed_at", columnDefinition = "timestamptz")
    private Instant reviewedAt;

    @AssertTrue(message = "Thời gian về phải sau thời gian đi")
    public boolean isTimeRangeValid() {
        return departureAt == null || returnAt == null || returnAt.isAfter(departureAt);
    }
}
