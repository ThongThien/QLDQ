package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.GuardDtos.GuardWeekJobResponse;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekRequest;
import com.qldq.qldqapi.dto.GuardDtos.GuardWeekResponse;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.exception.ConflictException;
import com.qldq.qldqapi.exception.NotFoundException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;

@Service
public class GuardWeekGenerationJobService {
    private final Map<UUID, JobState> jobs = new ConcurrentHashMap<>();
    private final Map<LocalDate, UUID> activeWeeks = new ConcurrentHashMap<>();
    private final Executor executor;
    private final GuardWeekService guardWeekService;
    private final UserAccessService accessService;

    public GuardWeekGenerationJobService(
            @Qualifier("guardGenerationTaskExecutor") Executor executor,
            GuardWeekService guardWeekService,
            UserAccessService accessService
    ) {
        this.executor = executor;
        this.guardWeekService = guardWeekService;
        this.accessService = accessService;
    }

    public GuardWeekJobResponse start(Long actorId, GuardWeekRequest request) {
        accessService.requireCommander(actorId);
        if (request.weekStartDate().getDayOfWeek() != DayOfWeek.MONDAY) {
            throw new BusinessException("Ngày bắt đầu tuần phải là Thứ Hai");
        }
        pruneFinishedJobs();
        UUID existingId = activeWeeks.get(request.weekStartDate());
        if (existingId != null) {
            JobState existing = jobs.get(existingId);
            if (existing != null) return existing.response();
            activeWeeks.remove(request.weekStartDate(), existingId);
        }

        UUID id = UUID.randomUUID();
        JobState state = new JobState(id, actorId, request.weekStartDate());
        UUID competing = activeWeeks.putIfAbsent(request.weekStartDate(), id);
        if (competing != null) {
            JobState existing = jobs.get(competing);
            if (existing != null) return existing.response();
            throw new ConflictException("Tuần này đang được tạo lịch gác");
        }
        jobs.put(id, state);
        try {
            executor.execute(() -> execute(state, request));
        } catch (TaskRejectedException exception) {
            jobs.remove(id);
            activeWeeks.remove(request.weekStartDate(), id);
            throw new BusinessException("Hệ thống đang xử lý nhiều tác vụ. Vui lòng thử lại sau.");
        }
        return state.response();
    }

    public GuardWeekJobResponse get(Long actorId, UUID jobId) {
        accessService.requireCommander(actorId);
        JobState state = jobs.get(jobId);
        if (state == null) throw new NotFoundException("Không tìm thấy tiến trình tạo lịch gác");
        return state.response();
    }

    private void execute(JobState state, GuardWeekRequest request) {
        state.running();
        try {
            GuardWeekResponse result = guardWeekService.generate(state.actorId, request, state::progress);
            state.complete(result);
        } catch (DataIntegrityViolationException exception) {
            state.fail("Tuần đã chọn đã có lịch gác; hệ thống đã ngăn tạo dữ liệu trùng lặp.");
        } catch (BusinessException | ConflictException exception) {
            state.fail(exception.getMessage());
        } catch (Exception exception) {
            state.fail("Không thể tạo lịch gác tuần. Vui lòng kiểm tra kết nối và thử lại.");
        } finally {
            activeWeeks.remove(state.weekStartDate, state.id);
        }
    }

    private void pruneFinishedJobs() {
        Instant threshold = Instant.now().minus(1, ChronoUnit.HOURS);
        jobs.entrySet().removeIf(entry -> entry.getValue().isFinished()
                && entry.getValue().updatedAt.isBefore(threshold));
    }

    private static final class JobState {
        private final UUID id;
        private final Long actorId;
        private final LocalDate weekStartDate;
        private volatile String status = "QUEUED";
        private volatile int progress = 2;
        private volatile String message = "Đã tiếp nhận yêu cầu tạo lịch";
        private volatile GuardWeekResponse result;
        private volatile String error;
        private volatile Instant updatedAt = Instant.now();

        private JobState(UUID id, Long actorId, LocalDate weekStartDate) {
            this.id = id;
            this.actorId = actorId;
            this.weekStartDate = weekStartDate;
        }

        private void running() {
            status = "RUNNING";
            progress(5, "Đang kiểm tra tuần và dữ liệu phân công");
        }

        private void progress(int value, String description) {
            progress = Math.max(progress, Math.min(value, 98));
            message = description;
            updatedAt = Instant.now();
        }

        private void complete(GuardWeekResponse value) {
            result = value;
            progress = 100;
            status = "COMPLETED";
            message = "Đã tạo và đồng bộ đầy đủ lịch gác tuần";
            updatedAt = Instant.now();
        }

        private void fail(String description) {
            status = "FAILED";
            error = description;
            message = "Tạo lịch không thành công";
            updatedAt = Instant.now();
        }

        private boolean isFinished() {
            return "COMPLETED".equals(status) || "FAILED".equals(status);
        }

        private GuardWeekJobResponse response() {
            return new GuardWeekJobResponse(id, weekStartDate, status, progress, message, result, error);
        }
    }
}
