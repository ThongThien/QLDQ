package com.qldq.qldqapi.dto;

import com.qldq.qldqapi.entity.enums.LeaveRequestStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.OffsetDateTime;

public final class LeaveRequestDtos {
    private LeaveRequestDtos() {
    }

    public record CreateRequest(
            @NotBlank @Size(max = 1000) String reason,
            @NotNull OffsetDateTime departureAt,
            @NotNull OffsetDateTime returnAt
    ) {
    }

    public record DecisionRequest(
            @NotNull LeaveRequestStatus status,
            @Size(max = 1000) String reason
    ) {
    }

    public record Response(
            Long id,
            GuardDtos.SoldierBrief soldier,
            String reason,
            OffsetDateTime departureAt,
            OffsetDateTime returnAt,
            LeaveRequestStatus status,
            String decisionReason,
            GuardDtos.SoldierBrief reviewedBy,
            Instant reviewedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
