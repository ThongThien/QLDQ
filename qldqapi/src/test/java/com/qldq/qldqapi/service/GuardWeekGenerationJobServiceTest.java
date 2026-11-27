package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.GuardDtos.GuardTeamRequest;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekRequest;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekResponse;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GuardWeekGenerationJobServiceTest {
    @Test
    void repeatedRequestForRunningWeekReturnsSameJob() {
        AtomicReference<Runnable> queued = new AtomicReference<>();
        Executor pausedExecutor = queued::set;
        UserAccessService accessService = mock(UserAccessService.class);
        GuardWeekGenerationJobService service = new GuardWeekGenerationJobService(
                pausedExecutor, mock(GuardWeekService.class), accessService);
        GuardWeekRequest request = request();

        var first = service.start(1L, request);
        var second = service.start(1L, request);

        assertEquals(first.jobId(), second.jobId());
        assertEquals("QUEUED", second.status());
        assertNotNull(queued.get());
        verify(accessService, times(2)).requireCommander(1L);
    }

    @Test
    void completedJobExposesResultAndFullProgress() {
        GuardWeekService generator = mock(GuardWeekService.class);
        LocalDate monday = LocalDate.of(2026, 11, 23);
        GuardWeekResponse result = new GuardWeekResponse(monday, monday.plusDays(6), 84, 168);
        when(generator.generate(eq(1L), any(GuardWeekRequest.class), any())).thenReturn(result);
        GuardWeekGenerationJobService service = new GuardWeekGenerationJobService(
                Runnable::run, generator, mock(UserAccessService.class));

        var job = service.start(1L, new GuardWeekRequest(monday,
                List.of(new GuardTeamRequest(List.of(2L, 3L)))));

        assertEquals("COMPLETED", job.status());
        assertEquals(100, job.progress());
        assertEquals(84, job.result().createdShiftCount());
    }

    private GuardWeekRequest request() {
        return new GuardWeekRequest(LocalDate.of(2026, 11, 23),
                List.of(new GuardTeamRequest(List.of(2L, 3L))));
    }
}
