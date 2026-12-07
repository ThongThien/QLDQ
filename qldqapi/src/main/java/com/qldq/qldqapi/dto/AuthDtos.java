package com.qldq.qldqapi.dto;

import com.qldq.qldqapi.entity.enums.UserRole;
import com.qldq.qldqapi.security.AuthenticatedUser;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.dto.SoldierDtos.SquadResponse;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record LoginRequest(
            @NotBlank @Size(max = 50) String username,
            @NotBlank @Size(max = 200) String password
    ) {
    }

    public record AuthUserResponse(
            Long id,
            String username,
            String fullName,
            String rankOrPosition,
            UserRole role,
            SquadResponse squad
    ) {
        public static AuthUserResponse from(AuthenticatedUser user) {
            return new AuthUserResponse(user.id(), user.username(), user.fullName(), user.rankOrPosition(), user.role(), null);
        }

        public static AuthUserResponse from(UserAccount user) {
            SquadResponse squad = user.getSquad() == null ? null : new SquadResponse(
                    user.getSquad().getId(), user.getSquad().getCode(), user.getSquad().getName(),
                    user.getSquad().getDisplayOrder());
            return new AuthUserResponse(user.getId(), user.getUsername(), user.getFullName(),
                    user.getRankOrPosition(), user.getRole(), squad);
        }
    }

    public record ChangePasswordRequest(
            @NotBlank @Size(max = 200) String currentPassword,
            @NotBlank @Size(min = 8, max = 72) String newPassword
    ) { }

    public record CsrfTokenResponse(String headerName, String parameterName, String token) {
    }
}
