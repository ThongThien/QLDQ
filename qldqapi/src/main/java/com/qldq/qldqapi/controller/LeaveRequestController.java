package com.qldq.qldqapi.controller;

import com.qldq.qldqapi.dto.LeaveRequestDtos.CreateRequest;
import com.qldq.qldqapi.dto.LeaveRequestDtos.DecisionRequest;
import com.qldq.qldqapi.dto.LeaveRequestDtos.Response;
import com.qldq.qldqapi.dto.PagedResponse;
import com.qldq.qldqapi.entity.enums.LeaveRequestStatus;
import com.qldq.qldqapi.security.AuthenticatedUser;
import com.qldq.qldqapi.service.LeaveRequestService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/leave-requests")
public class LeaveRequestController {
    private final LeaveRequestService service;

    public LeaveRequestController(LeaveRequestService service) {
        this.service = service;
    }

    @GetMapping
    public PagedResponse<Response> search(@AuthenticationPrincipal AuthenticatedUser actor,
                                          @RequestParam(required = false) LeaveRequestStatus status,
                                          @RequestParam(required = false) LocalDate from,
                                          @RequestParam(required = false) LocalDate to,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "20") int size) {
        return service.search(actor.id(), status, from, to,
                PageRequests.of(page, size, Sort.by("createdAt").descending()));
    }

    @GetMapping("/{requestId}")
    public Response get(@AuthenticationPrincipal AuthenticatedUser actor, @PathVariable Long requestId) {
        return service.get(actor.id(), requestId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Response create(@AuthenticationPrincipal AuthenticatedUser actor,
                           @Valid @RequestBody CreateRequest request) {
        return service.create(actor.id(), request);
    }

    @PatchMapping("/{requestId}/decision")
    public Response decide(@AuthenticationPrincipal AuthenticatedUser actor, @PathVariable Long requestId,
                           @Valid @RequestBody DecisionRequest request) {
        return service.decide(actor.id(), requestId, request);
    }
}
