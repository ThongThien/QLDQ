package com.qldq.qldqapi.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class PushDtos {
    private PushDtos() {
    }

    public record PushKeysRequest(
            @NotBlank @Size(max = 255) String p256dh,
            @NotBlank @Size(max = 255) String auth
    ) {
    }

    public record PushSubscriptionRequest(
            @NotBlank @Size(max = 1000) String endpoint,
            @NotNull @Valid PushKeysRequest keys
    ) {
    }

    public record PushUnsubscribeRequest(@NotBlank @Size(max = 1000) String endpoint) {
    }

    public record PushStatusResponse(boolean supported, String publicKey, long activeDeviceCount) {
    }

    public record PushSubscriptionResponse(boolean subscribed, long activeDeviceCount) {
    }
}
