package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.GuardDtos.GuardShiftRequest;
import com.qldq.qldqapi.config.BusinessClock;
import com.qldq.qldqapi.dto.GuardDtos.GuardShiftResponse;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekRequest;
import com.qldq.qldqapi.dto.GuardDtos.GuardTeamRequest;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekResponse;
import com.qldq.qldqapi.dto.WorkScheduleDtos.ScheduleRequest;
import com.qldq.qldqapi.entity.GuardShift;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.entity.enums.*;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.exception.ConflictException;
import com.qldq.qldqapi.repository.GuardShiftRepository;
import com.qldq.qldqapi.repository.GuardWeekSignOffRepository;
import com.qldq.qldqapi.repository.NotificationRepository;
import com.qldq.qldqapi.repository.UserAccountRepository;
import com.qldq.qldqapi.repository.WorkItemRepository;
import com.qldq.qldqapi.repository.WorkScheduleRepository;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BusinessServiceTest {

    @Test
    void acceptsOvernightGuardShift() {
        GuardShiftRepository shiftRepository = mock(GuardShiftRepository.class);
        UserAccountRepository userRepository = mock(UserAccountRepository.class);
        UserAccessService accessService = mock(UserAccessService.class);
        UserAccount commander = user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true);
        UserAccount soldier = user(2L, "chiensi01", "Chiến sĩ Một", UserRole.SOLDIER, true);
        when(accessService.requireCommander(1L)).thenReturn(commander);
        when(userRepository.findAllById(any())).thenReturn(List.of(soldier));
        when(shiftRepository.save(any(GuardShift.class))).thenAnswer(invocation -> invocation.getArgument(0));
        GuardShiftService service = new GuardShiftService(
                shiftRepository, userRepository, accessService,
                mock(NotificationService.class), mock(ActivityLogService.class), new BusinessClock(), mock(GuardWeekService.class));

        GuardShiftResponse result = service.create(1L, new GuardShiftRequest(
                OffsetDateTime.parse("2026-11-05T22:00:00+07:00"),
                OffsetDateTime.parse("2026-11-06T00:00:00+07:00"),
                "Cổng chính", null, GuardShiftStatus.DRAFT, List.of(2L)
        ));

        assertEquals(LocalDate.of(2026, 11, 5), result.date());
        assertEquals(1, result.assignments().size());
    }

    @Test
    void rejectsInactiveSoldierAssignment() {
        GuardShiftRepository shiftRepository = mock(GuardShiftRepository.class);
        UserAccountRepository userRepository = mock(UserAccountRepository.class);
        UserAccessService accessService = mock(UserAccessService.class);
        when(accessService.requireCommander(1L))
                .thenReturn(user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true));
        when(userRepository.findAllById(any()))
                .thenReturn(List.of(user(2L, "chiensi01", "Chiến sĩ Một", UserRole.SOLDIER, false)));
        GuardShiftService service = new GuardShiftService(
                shiftRepository, userRepository, accessService,
                mock(NotificationService.class), mock(ActivityLogService.class), new BusinessClock(), mock(GuardWeekService.class));

        BusinessException exception = assertThrows(BusinessException.class, () -> service.create(1L,
                new GuardShiftRequest(
                        OffsetDateTime.parse("2026-11-05T07:00:00+07:00"),
                        OffsetDateTime.parse("2026-11-05T09:00:00+07:00"),
                        "Cổng chính", null, GuardShiftStatus.DRAFT, List.of(2L)
                )));

        assertTrue(exception.getMessage().contains("vô hiệu hóa"));
        verifyNoInteractions(shiftRepository);
    }

    @Test
    void rejectsScheduleThatDoesNotStartOnMonday() {
        WorkScheduleService service = new WorkScheduleService(
                mock(WorkScheduleRepository.class), mock(WorkItemRepository.class),
                mock(UserAccountRepository.class), mock(UserAccessService.class),
                mock(NotificationService.class), mock(NotificationRepository.class), mock(ActivityLogService.class),
                new BusinessClock()
        );

        assertThrows(BusinessException.class, () -> service.create(1L, ScheduleType.WEEKLY_WORK,
                new ScheduleRequest("Lịch sai tuần", LocalDate.of(2026, 11, 3),
                        null, null, ScheduleStatus.DRAFT)));
    }

    @Test
    void rejectsGuardWeekThatDoesNotStartOnMonday() {
        UserAccessService accessService = mock(UserAccessService.class);
        when(accessService.requireCommander(1L))
                .thenReturn(user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true));
        GuardShiftService service = new GuardShiftService(
                mock(GuardShiftRepository.class), mock(UserAccountRepository.class), accessService,
                mock(NotificationService.class), mock(ActivityLogService.class), new BusinessClock(), mock(GuardWeekService.class));

        assertThrows(BusinessException.class, () ->
                service.generateWeek(1L, new GuardWeekRequest(LocalDate.of(2026, 11, 3),
                        List.of(new GuardTeamRequest(List.of(2L, 3L))))));
    }

    @Test
    void generatesFullGuardWeekWithRandomizedActiveSoldiers() {
        GuardShiftRepository shiftRepository = mock(GuardShiftRepository.class);
        UserAccountRepository userRepository = mock(UserAccountRepository.class);
        UserAccessService accessService = mock(UserAccessService.class);
        UserAccount commander = user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true);
        List<UserAccount> soldiers = List.of(
                user(2L, "chiensi01", "Chiến sĩ Một", UserRole.SOLDIER, true),
                user(3L, "chiensi02", "Chiến sĩ Hai", UserRole.SOLDIER, true),
                user(4L, "chiensi03", "Chiến sĩ Ba", UserRole.SOLDIER, true),
                user(5L, "chiensi04", "Chiến sĩ Bốn", UserRole.SOLDIER, true));
        when(accessService.requireCommander(1L)).thenReturn(commander);
        when(userRepository.findAllByRoleAndActiveTrueOrderByFullName(UserRole.SOLDIER)).thenReturn(soldiers);
        when(userRepository.findAllById(any())).thenAnswer(invocation -> {
            List<Long> ids = new ArrayList<>();
            invocation.<Iterable<Long>>getArgument(0).forEach(ids::add);
            return soldiers.stream().filter(item -> ids.contains(item.getId())).toList();
        });
        AtomicLong sequence = new AtomicLong(1000);
        AtomicReference<List<GuardShift>> generatedShifts = new AtomicReference<>();
        when(shiftRepository.saveAll(any())).thenAnswer(invocation -> {
            List<GuardShift> shifts = invocation.getArgument(0);
            shifts.forEach(shift -> shift.setId(sequence.getAndIncrement()));
            generatedShifts.set(shifts);
            return shifts;
        });
        NotificationService notificationService = mock(NotificationService.class);
        GuardShiftService service = new GuardShiftService(
                shiftRepository, userRepository, accessService,
                notificationService, mock(ActivityLogService.class), new BusinessClock(), mock(GuardWeekService.class));

        GuardWeekResponse result = service.generateWeek(
                1L, new GuardWeekRequest(LocalDate.of(2026, 11, 9),
                        List.of(new GuardTeamRequest(List.of(2L, 3L)))));

        assertEquals(84, result.createdShiftCount());
        assertEquals(168, result.assignmentCount());
        verify(shiftRepository).saveAll(argThat(shifts -> ((List<?>) shifts).size() == 84));
        Long mondaySevenOClockSoldier = generatedShifts.get().get(0).getAssignments().getFirst().getSoldier().getId();
        List<Long> tuesdayNineOClockSoldiers = generatedShifts.get().get(13).getAssignments().stream()
                .map(assignment -> assignment.getSoldier().getId()).toList();
        assertTrue(tuesdayNineOClockSoldiers.contains(mondaySevenOClockSoldier),
                "A soldier must rotate forward by one two-hour slot on the next day");
        verify(notificationService).guardWeekAssigned(
                eq(LocalDate.of(2026, 11, 9)), eq(LocalDate.of(2026, 11, 15)), eq(1000L), anySet());
    }

    @Test
    void rejectsDuplicateGuardWeek() {
        GuardShiftRepository shiftRepository = mock(GuardShiftRepository.class);
        UserAccessService accessService = mock(UserAccessService.class);
        when(accessService.requireCommander(1L))
                .thenReturn(user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true));
        when(shiftRepository.countByStartAtGreaterThanEqualAndStartAtLessThan(any(), any())).thenReturn(1L);
        GuardShiftService service = new GuardShiftService(
                shiftRepository, mock(UserAccountRepository.class), accessService,
                mock(NotificationService.class), mock(ActivityLogService.class), new BusinessClock(), mock(GuardWeekService.class));

        assertThrows(ConflictException.class, () ->
                service.generateWeek(1L, new GuardWeekRequest(LocalDate.of(2026, 11, 9),
                        List.of(new GuardTeamRequest(List.of(2L, 3L))))));
        verify(shiftRepository, never()).saveAll(any());
    }

    @Test
    void teamRotationLimitsDailyLoadAndPreventsConsecutiveNights() {
        GuardShiftRepository shiftRepository = mock(GuardShiftRepository.class);
        UserAccountRepository userRepository = mock(UserAccountRepository.class);
        UserAccessService accessService = mock(UserAccessService.class);
        UserAccount commander = user(1L, "chihuy", "Chỉ huy", UserRole.COMMANDER, true);
        List<UserAccount> soldiers = new ArrayList<>();
        List<GuardTeamRequest> teams = new ArrayList<>();
        long nextSoldierId = 2L;
        int[] teamSizes = {3, 3, 3, 3, 2};
        for (int team = 0; team < teamSizes.length; team++) {
            List<Long> ids = new ArrayList<>();
            for (int member = 0; member < teamSizes[team]; member++) {
                long id = nextSoldierId++;
                soldiers.add(user(id, "cs" + id, "Chiến sĩ " + id, UserRole.SOLDIER, true));
                ids.add(id);
            }
            teams.add(new GuardTeamRequest(ids));
        }
        when(accessService.requireCommander(1L)).thenReturn(commander);
        when(userRepository.findAllById(any())).thenReturn(soldiers);
        AtomicReference<List<GuardShift>> generated = new AtomicReference<>();
        when(shiftRepository.saveAll(any())).thenAnswer(invocation -> {
            List<GuardShift> shifts = invocation.getArgument(0);
            AtomicLong ids = new AtomicLong(1000);
            shifts.forEach(shift -> shift.setId(ids.getAndIncrement()));
            generated.set(shifts);
            return shifts;
        });
        GuardWeekService service = new GuardWeekService(shiftRepository, mock(GuardWeekSignOffRepository.class),
                userRepository, accessService, mock(NotificationService.class), mock(ActivityLogService.class),
                mock(org.springframework.security.crypto.password.PasswordEncoder.class));

        GuardWeekResponse response = service.generate(1L,
                new GuardWeekRequest(LocalDate.of(2026, 11, 9), teams));

        assertEquals(84, response.createdShiftCount());
        Map<LocalDate, Map<Long, Integer>> daily = new HashMap<>();
        Map<Long, Set<LocalDate>> nightDays = new HashMap<>();
        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        for (GuardShift shift : generated.get()) {
            LocalDate date = GuardDutyTime.dutyDate(shift.getStartAt());
            int hour = shift.getStartAt().toInstant().atZone(zone).getHour();
            boolean night = hour >= 21 || hour < 5;
            assertEquals(2, shift.getAssignments().size());
            shift.getAssignments().forEach(assignment -> {
                daily.computeIfAbsent(date, ignored -> new HashMap<>())
                        .merge(assignment.getSoldier().getId(), 1, Integer::sum);
                if (night) nightDays.computeIfAbsent(assignment.getSoldier().getId(), ignored -> new HashSet<>()).add(date);
            });
        }
        assertTrue(daily.values().stream().flatMap(loads -> loads.values().stream()).allMatch(load -> load <= 2));
        assertTrue(nightDays.values().stream().allMatch(days -> days.stream()
                .noneMatch(day -> days.contains(day.plusDays(1)))));
    }

    private UserAccount user(Long id, String username, String fullName, UserRole role, boolean active) {
        UserAccount user = new UserAccount();
        user.setId(id);
        user.setUsername(username);
        user.setFullName(fullName);
        user.setRole(role);
        user.setActive(active);
        return user;
    }
}
