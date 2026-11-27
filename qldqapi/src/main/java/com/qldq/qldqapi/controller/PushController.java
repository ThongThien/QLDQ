package com.qldq.qldqapi.controller;

import com.qldq.qldqapi.dto.PushDtos.PushStatusResponse;
import com.qldq.qldqapi.dto.PushDtos.PushSubscriptionRequest;
import com.qldq.qldqapi.dto.PushDtos.PushSubscriptionResponse;
import com.qldq.qldqapi.dto.PushDtos.PushUnsubscribeRequest;
import com.qldq.qldqapi.security.AuthenticatedUser;
import com.qldq.qldqapi.service.PushSubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/push")
public class PushController {
    private final PushSubscriptionService service;

    public PushController(PushSubscriptionService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public PushStatusResponse status(@AuthenticationPrincipal AuthenticatedUser actor) {
        return service.status(actor.id());
    }

    @PostMapping("/subscribe")
    public PushSubscriptionResponse subscribe(
            @AuthenticationPrincipal AuthenticatedUser actor,
            @Valid @RequestBody PushSubscriptionRequest request,
            @RequestHeader(value = "User-Agent", required = false) String userAgent
    ) {
        return service.subscribe(actor.id(), request, userAgent);
    }

    @PostMapping("/unsubscribe")
    public PushSubscriptionResponse unsubscribe(
            @AuthenticationPrincipal AuthenticatedUser actor,
            @Valid @RequestBody PushUnsubscribeRequest request
    ) {
        return service.unsubscribe(actor.id(), request.endpoint());
    }

    @PostMapping("/test")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void test(@AuthenticationPrincipal AuthenticatedUser actor) {
        service.sendTest(actor.id());
    }
}
