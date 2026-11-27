package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.GuardDtos.SoldierBrief;
import com.qldq.qldqapi.dto.LeaveRequestDtos.CreateRequest;
import com.qldq.qldqapi.dto.LeaveRequestDtos.DecisionRequest;
import com.qldq.qldqapi.dto.LeaveRequestDtos.Response;
import com.qldq.qldqapi.dto.PagedResponse;
import com.qldq.qldqapi.entity.LeaveRequest;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.entity.enums.*;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.exception.ConflictException;
import com.qldq.qldqapi.exception.ForbiddenException;
import com.qldq.qldqapi.exception.NotFoundException;
import com.qldq.qldqapi.repository.LeaveRequestRepository;
import com.qldq.qldqapi.repository.UserAccountRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;

@Service
@Transactional
public class LeaveRequestService {
    private final LeaveRequestRepository repository;
    private final UserAccountRepository userRepository;
    private final UserAccessService accessService;
    private final NotificationService notificationService;
    private final ActivityLogService activityLogService;

    public LeaveRequestService(LeaveRequestRepository repository, UserAccountRepository userRepository,
                               UserAccessService accessService, NotificationService notificationService,
                               ActivityLogService activityLogService) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.notificationService = notificationService;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public PagedResponse<Response> search(Long actorId, LeaveRequestStatus status, LocalDate from,
                                          LocalDate to, Pageable pageable) {
        UserAccount actor = accessService.requireActiveUser(actorId);
        Specification<LeaveRequest> filters = (root, query, builder) -> builder.conjunction();
        if (actor.getRole() == UserRole.SOLDIER) {
            filters = filters.and((root, query, builder) -> builder.equal(root.get("soldier").get("id"), actorId));
        }
        if (status != null) {
            filters = filters.and((root, query, builder) -> builder.equal(root.get("status"), status));
        }
        if (from != null) {
            filters = filters.and((root, query, builder) -> builder.greaterThanOrEqualTo(
                    root.get("departureAt"), from.atStartOfDay(com.qldq.qldqapi.config.BusinessTime.ZONE_ID).toOffsetDateTime()));
        }
        if (to != null) {
            filters = filters.and((root, query, builder) -> builder.lessThan(
                    root.get("departureAt"), to.plusDays(1).atStartOfDay(com.qldq.qldqapi.config.BusinessTime.ZONE_ID).toOffsetDateTime()));
        }
        Page<LeaveRequest> page = repository.findAll(filters, pageable);
        return PagedResponse.from(page, page.getContent().stream().map(this::toResponse).toList());
    }

    @Transactional(readOnly = true)
    public Response get(Long actorId, Long requestId) {
        UserAccount actor = accessService.requireActiveUser(actorId);
        LeaveRequest request = requireRequest(requestId);
        requireCanView(actor, request);
        return toResponse(request);
    }

    public Response create(Long actorId, CreateRequest input) {
        UserAccount soldier = accessService.requireSoldier(actorId);
        if (!input.returnAt().isAfter(input.departureAt())) {
            throw new BusinessException("Thời gian về phải sau thời gian đi");
        }
        LeaveRequest request = new LeaveRequest();
        request.setSoldier(soldier);
        request.setReason(input.reason().trim());
        request.setDepartureAt(input.departureAt());
        request.setReturnAt(input.returnAt());
        request.setStatus(LeaveRequestStatus.PENDING);
        request = repository.save(request);

        notificationService.leaveRequestSubmitted(request,
                userRepository.findAllByRoleAndActiveTrueOrderByFullName(UserRole.COMMANDER));
        activityLogService.record(soldier, ActivityAction.LEAVE_REQUEST_SUBMITTED,
                ActivityTargetType.LEAVE_REQUEST, request.getId(),
                soldier.getFullName() + " đã gửi đơn xin về tranh thủ.");
        return toResponse(request);
    }

    public Response decide(Long actorId, Long requestId, DecisionRequest input) {
        UserAccount commander = accessService.requireCommander(actorId);
        if (input.status() != LeaveRequestStatus.APPROVED && input.status() != LeaveRequestStatus.REJECTED) {
            throw new BusinessException("Chỉ có thể duyệt hoặc không duyệt đơn");
        }
        String reason = input.reason() == null ? "" : input.reason().trim();
        if (input.status() == LeaveRequestStatus.REJECTED && reason.isBlank()) {
            throw new BusinessException("Vui lòng nhập lý do không duyệt");
        }
        LeaveRequest request = requireRequest(requestId);
        if (request.getStatus() != LeaveRequestStatus.PENDING) {
            throw new ConflictException("Đơn này đã được xử lý trước đó");
        }
        request.setStatus(input.status());
        request.setDecisionReason(reason.isBlank() ? null : reason);
        request.setReviewedBy(commander);
        request.setReviewedAt(Instant.now());
        request = repository.save(request);

        notificationService.leaveRequestDecided(request);
        ActivityAction action = input.status() == LeaveRequestStatus.APPROVED
                ? ActivityAction.LEAVE_REQUEST_APPROVED : ActivityAction.LEAVE_REQUEST_REJECTED;
        activityLogService.record(commander, action, ActivityTargetType.LEAVE_REQUEST, request.getId(),
                (input.status() == LeaveRequestStatus.APPROVED ? "Đã duyệt" : "Không duyệt")
                        + " đơn xin về tranh thủ của " + request.getSoldier().getFullName() + ".");
        return toResponse(request);
    }

    private LeaveRequest requireRequest(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Không tìm thấy đơn xin về tranh thủ"));
    }

    private void requireCanView(UserAccount actor, LeaveRequest request) {
        if (actor.getRole() != UserRole.COMMANDER && !request.getSoldier().getId().equals(actor.getId())) {
            throw new ForbiddenException("Bạn không có quyền xem đơn này");
        }
    }

    private Response toResponse(LeaveRequest request) {
        return new Response(request.getId(), brief(request.getSoldier()), request.getReason(),
                request.getDepartureAt(), request.getReturnAt(), request.getStatus(), request.getDecisionReason(),
                request.getReviewedBy() == null ? null : brief(request.getReviewedBy()), request.getReviewedAt(),
                request.getCreatedAt(), request.getUpdatedAt());
    }

    private SoldierBrief brief(UserAccount user) {
        return new SoldierBrief(user.getId(), user.getUsername(), user.getFullName(),
                user.getRankOrPosition(), user.isActive());
    }
}
