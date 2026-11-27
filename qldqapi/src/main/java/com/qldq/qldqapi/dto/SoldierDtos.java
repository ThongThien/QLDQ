package com.qldq.qldqapi.dto;

import com.qldq.qldqapi.entity.enums.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class SoldierDtos {
    private SoldierDtos() {
    }

    public record SoldierCreateRequest(
            @NotBlank @Size(min = 3, max = 50)
            @Pattern(regexp = "^[a-zA-Z0-9._-]+$", message = "Username chỉ được chứa chữ, số, dấu chấm, gạch dưới hoặc gạch ngang")
            String username,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotBlank @Size(max = 150) String fullName,
            @Size(max = 100) String rankOrPosition,
            Boolean active,
            Long squadId,
            List<Long> dutyTagIds
    ) {
    }

    public record SoldierUpdateRequest(
            @NotBlank @Size(max = 150) String fullName,
            @Size(max = 100) String rankOrPosition,
            @Size(min = 8, max = 72) String password,
            Boolean active,
            Long squadId,
            List<Long> dutyTagIds
    ) { }

    public record SquadResponse(Long id, String code, String name, int displayOrder) { }

    public record DutyTagResponse(Long id, String name, boolean guardEligible) { }

    public record DutyTagCreateRequest(
            @NotBlank @Size(max = 80) String name,
            Boolean guardEligible
    ) { }

    public record RosterMetadataResponse(List<SquadResponse> squads, List<DutyTagResponse> dutyTags) { }

    public record SoldierResponse(
            Long id,
            String username,
            String fullName,
            UserRole role,
            String rankOrPosition,
            boolean active,
            SquadResponse squad,
            List<DutyTagResponse> dutyTags,
            boolean guardEligible,
            long assignedShiftCount,
            long completedShiftCount,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
