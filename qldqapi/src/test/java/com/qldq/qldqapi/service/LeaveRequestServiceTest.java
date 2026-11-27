package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.LeaveRequestDtos.CreateRequest;
import com.qldq.qldqapi.dto.LeaveRequestDtos.DecisionRequest;
import com.qldq.qldqapi.entity.LeaveRequest;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.entity.enums.LeaveRequestStatus;
import com.qldq.qldqapi.entity.enums.UserRole;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.repository.LeaveRequestRepository;
import com.qldq.qldqapi.repository.UserAccountRepository;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class LeaveRequestServiceTest {
    @Test
    void soldierCanSubmitValidRequestAndCommanderIsNotified() {
        LeaveRequestRepository repository = mock(LeaveRequestRepository.class);
        UserAccountRepository users = mock(UserAccountRepository.class);
        UserAccessService access = mock(UserAccessService.class);
        NotificationService notifications = mock(NotificationService.class);
        ActivityLogService logs = mock(ActivityLogService.class);
        UserAccount soldier = user(2L, "chiensi01", UserRole.SOLDIER);
        UserAccount commander = user(1L, "chihuy", UserRole.COMMANDER);
        when(access.requireSoldier(2L)).thenReturn(soldier);
        when(users.findAllByRoleAndActiveTrueOrderByFullName(UserRole.COMMANDER)).thenReturn(List.of(commander));
        when(repository.save(any(LeaveRequest.class))).thenAnswer(invocation -> {
            LeaveRequest request = invocation.getArgument(0);
            request.setId(10L);
            return request;
        });
        LeaveRequestService service = new LeaveRequestService(repository, users, access, notifications, logs);

        var result = service.create(2L, new CreateRequest("Việc gia đình",
                OffsetDateTime.parse("2026-11-23T07:00:00+07:00"),
                OffsetDateTime.parse("2026-11-23T18:00:00+07:00")));

        assertEquals(LeaveRequestStatus.PENDING, result.status());
        assertEquals("Việc gia đình", result.reason());
        verify(notifications).leaveRequestSubmitted(any(LeaveRequest.class), eq(List.of(commander)));
    }

    @Test
    void rejectionRequiresReason() {
        LeaveRequestRepository repository = mock(LeaveRequestRepository.class);
        UserAccessService access = mock(UserAccessService.class);
        when(access.requireCommander(1L)).thenReturn(user(1L, "chihuy", UserRole.COMMANDER));
        LeaveRequestService service = new LeaveRequestService(repository, mock(UserAccountRepository.class), access,
                mock(NotificationService.class), mock(ActivityLogService.class));

        BusinessException error = assertThrows(BusinessException.class, () ->
                service.decide(1L, 10L, new DecisionRequest(LeaveRequestStatus.REJECTED, " ")));

        assertTrue(error.getMessage().contains("lý do"));
        verify(repository, never()).findById(any());
    }

    @Test
    void commanderCanApprovePendingRequestOnlyOnce() {
        LeaveRequestRepository repository = mock(LeaveRequestRepository.class);
        UserAccessService access = mock(UserAccessService.class);
        UserAccount commander = user(1L, "chihuy", UserRole.COMMANDER);
        LeaveRequest request = new LeaveRequest();
        request.setId(10L);
        request.setSoldier(user(2L, "chiensi01", UserRole.SOLDIER));
        request.setReason("Việc gia đình");
        request.setDepartureAt(OffsetDateTime.parse("2026-11-23T07:00:00+07:00"));
        request.setReturnAt(OffsetDateTime.parse("2026-11-23T18:00:00+07:00"));
        request.setStatus(LeaveRequestStatus.PENDING);
        when(access.requireCommander(1L)).thenReturn(commander);
        when(repository.findById(10L)).thenReturn(Optional.of(request));
        when(repository.save(request)).thenReturn(request);
        LeaveRequestService service = new LeaveRequestService(repository, mock(UserAccountRepository.class), access,
                mock(NotificationService.class), mock(ActivityLogService.class));

        var result = service.decide(1L, 10L, new DecisionRequest(LeaveRequestStatus.APPROVED, "Đồng ý"));

        assertEquals(LeaveRequestStatus.APPROVED, result.status());
        assertEquals(commander, request.getReviewedBy());
        assertNotNull(request.getReviewedAt());
    }

    private UserAccount user(Long id, String username, UserRole role) {
        UserAccount user = new UserAccount();
        user.setId(id);
        user.setUsername(username);
        user.setFullName(username);
        user.setRole(role);
        user.setActive(true);
        return user;
    }
}
