package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.GuardDtos.*;
import com.qldq.qldqapi.entity.*;
import com.qldq.qldqapi.entity.enums.*;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.exception.ConflictException;
import com.qldq.qldqapi.exception.NotFoundException;
import com.qldq.qldqapi.repository.GuardShiftRepository;
import com.qldq.qldqapi.repository.GuardWeekSignOffRepository;
import com.qldq.qldqapi.repository.UserAccountRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.*;
import java.util.*;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;

@Service
@Transactional
public class GuardWeekService {
    private static final String MAIN_GATE = "Cổng chính";
    private static final int MIN_SOLDIERS_FOR_ROTATION = 12;
    private static final List<LocalTime> SHIFT_STARTS = List.of(
            LocalTime.of(7, 0), LocalTime.of(9, 0), LocalTime.of(11, 0), LocalTime.of(13, 0),
            LocalTime.of(15, 0), LocalTime.of(17, 0), LocalTime.of(19, 0), LocalTime.of(21, 0),
            LocalTime.of(23, 0), LocalTime.of(1, 0), LocalTime.of(3, 0), LocalTime.of(5, 0));
    private static final List<Integer> NIGHT_SLOTS = List.of(7, 8, 9, 10);
    private static final List<Integer> DAY_SLOTS = List.of(0, 1, 2, 3, 4, 5, 6, 11);

    private final GuardShiftRepository shiftRepository;
    private final GuardWeekSignOffRepository signOffRepository;
    private final UserAccountRepository userRepository;
    private final UserAccessService accessService;
    private final NotificationService notificationService;
    private final ActivityLogService activityLogService;
    private final PasswordEncoder passwordEncoder;

    public GuardWeekService(GuardShiftRepository shiftRepository,
                            GuardWeekSignOffRepository signOffRepository,
                            UserAccountRepository userRepository,
                            UserAccessService accessService,
                            NotificationService notificationService,
                            ActivityLogService activityLogService,
                            PasswordEncoder passwordEncoder) {
        this.shiftRepository = shiftRepository;
        this.signOffRepository = signOffRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.notificationService = notificationService;
        this.activityLogService = activityLogService;
        this.passwordEncoder = passwordEncoder;
    }

    public GuardWeekResponse generate(Long actorId, GuardWeekRequest request) {
        return generate(actorId, request, (progress, message) -> { });
    }

    public GuardWeekResponse generate(Long actorId, GuardWeekRequest request,
                                      BiConsumer<Integer, String> progressReporter) {
        progressReporter.accept(8, "Đang xác thực Chỉ huy và tuần được chọn");
        UserAccount commander = accessService.requireCommander(actorId);
        LocalDate weekStart = requireMonday(request.weekStartDate());
        OffsetDateTime from = GuardDutyTime.weekStart(weekStart);
        OffsetDateTime to = GuardDutyTime.weekEndExclusive(weekStart);
        if (shiftRepository.countByStartAtGreaterThanEqualAndStartAtLessThan(from, to) > 0) {
            throw new ConflictException("Tuần đã chọn đã có lịch gác; không thể tạo trùng tuần");
        }

        progressReporter.accept(15, "Đang kiểm tra các tổ gác và quân số");
        List<List<UserAccount>> teams = validateAndLoadTeams(request.teams());
        List<UserAccount> dailyDutyOfficers = validateDailyDutyOfficers(request.dailyDutyOfficerIds());
        Set<UserAccount> selectedSoldiers = teams.stream().flatMap(Collection::stream)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (selectedSoldiers.size() < MIN_SOLDIERS_FOR_ROTATION) {
            throw new BusinessException("Cần ít nhất 12 chiến sĩ để bảo đảm mỗi người không quá 2 ca/ngày "
                    + "và không trực đêm hai ngày liên tiếp");
        }

        List<PairCandidate> pairs = buildPairs(teams);
        progressReporter.accept(22, "Đang tính toán phương án xoay ca công bằng");
        boolean spreadNightAssignments = selectedSoldiers.size() >= 16;
        Map<Long, Integer> weeklyLoads = new HashMap<>();
        Map<Long, Integer> nightLoads = new HashMap<>();
        Map<Long, Integer> lastNightDays = new HashMap<>();
        Set<Long> previousNightSoldiers = Set.of();
        List<GuardShift> shifts = new ArrayList<>(84);

        for (int day = 0; day < 7; day++) {
            Map<Long, Integer> dailyLoads = new HashMap<>();
            Set<Long> currentNightSoldiers = new HashSet<>();
            PairCandidate[] assignedBySlot = new PairCandidate[SHIFT_STARTS.size()];

            for (int slot : NIGHT_SLOTS) {
                PairCandidate pair = choosePair(pairs, dailyLoads, weeklyLoads, nightLoads,
                        lastNightDays, previousNightSoldiers, currentNightSoldiers,
                        spreadNightAssignments, true, day, slot);
                assignedBySlot[slot] = pair;
                register(pair, dailyLoads, weeklyLoads, nightLoads, lastNightDays, currentNightSoldiers, true, day);
            }
            for (int slot : DAY_SLOTS) {
                PairCandidate pair = choosePair(pairs, dailyLoads, weeklyLoads, nightLoads,
                        lastNightDays, previousNightSoldiers, currentNightSoldiers,
                        spreadNightAssignments, false, day, slot);
                assignedBySlot[slot] = pair;
                register(pair, dailyLoads, weeklyLoads, nightLoads, lastNightDays, currentNightSoldiers, false, day);
            }

            LocalDate dutyDate = weekStart.plusDays(day);
            UserAccount dutyOfficer = dailyDutyOfficers.isEmpty() ? null : dailyDutyOfficers.get(day);
            for (int slot = 0; slot < SHIFT_STARTS.size(); slot++) {
                GuardShift shift = new GuardShift();
                ZonedDateTime start = GuardDutyTime.slotStart(dutyDate, SHIFT_STARTS.get(slot));
                shift.setStartAt(start.toOffsetDateTime());
                shift.setEndAt(start.plusHours(2).toOffsetDateTime());
                shift.setLocation(MAIN_GATE);
                shift.setNote((dutyOfficer == null ? "" : "Trực ban: " + dutyOfficer.getFullName() + ". ")
                        + "Thực hiện đúng quy định gác cổng; bàn giao đầy đủ khi hết ca.");
                shift.setStatus(GuardShiftStatus.PUBLISHED);
                shift.setCreatedBy(commander);
                addAssignments(shift, assignedBySlot[slot]);
                shifts.add(shift);
            }
            previousNightSoldiers = Set.copyOf(currentNightSoldiers);
            progressReporter.accept(22 + (day + 1) * 7,
                    "Đã xếp xong ngày " + (day + 1) + "/7");
        }

        progressReporter.accept(74, "Đang ghi 84 ca gác và 168 lượt phân công");
        List<GuardShift> saved = shiftRepository.saveAll(shifts);
        shiftRepository.flush();
        progressReporter.accept(88, "Đã lưu lịch, đang tạo thông báo cho chiến sĩ");
        notificationService.guardWeekAssigned(weekStart, weekStart.plusDays(6), saved.getFirst().getId(), selectedSoldiers);
        activityLogService.record(commander, ActivityAction.GUARD_CREATED, ActivityTargetType.GUARD_WEEK,
                saved.getFirst().getId(), "Đã tạo lịch gác tuần " + weekStart + " đến " + weekStart.plusDays(6)
                        + " theo tổ gác, tối đa 2 ca/ngày và không trực đêm liên tiếp.");
        progressReporter.accept(97, "Đang hoàn tất thông báo và nhật ký hoạt động");
        return new GuardWeekResponse(weekStart, weekStart.plusDays(6), saved.size(), saved.size() * 2);
    }

    @Transactional(readOnly = true)
    public GuardWeekSignOffResponse getSignOff(Long actorId, LocalDate weekStart) {
        accessService.requireActiveUser(actorId);
        requireMonday(weekStart);
        return signOffRepository.findByWeekStartDate(weekStart)
                .map(this::toResponse)
                .orElse(new GuardWeekSignOffResponse(weekStart, weekStart.plusDays(6), false,
                        null, null, null, null));
    }

    public GuardWeekSignOffResponse sign(Long actorId, LocalDate weekStart, GuardWeekSignRequest request) {
        UserAccount commander = accessService.requireCommander(actorId);
        requireMonday(weekStart);
        if (!passwordEncoder.matches(request.password(), commander.getPasswordHash())) {
            throw new BusinessException("Mật khẩu xác nhận không chính xác");
        }
        if (signOffRepository.existsByWeekStartDate(weekStart)) {
            throw new ConflictException("Lịch gác tuần này đã được ký chốt");
        }
        List<GuardShift> shifts = weekShifts(weekStart);
        autoCompleteMissingResults(shifts);
        validateReadyToSign(shifts);

        GuardWeekSignOff signOff = new GuardWeekSignOff();
        signOff.setWeekStartDate(weekStart);
        signOff.setWeekEndDate(weekStart.plusDays(6));
        signOff.setSignedBy(commander);
        signOff.setSignedAt(Instant.now());
        signOff.setDataHash(calculateHash(shifts));
        signOff.setNote(blankToNull(request.note()));
        GuardWeekSignOff saved = signOffRepository.save(signOff);
        activityLogService.record(commander, ActivityAction.GUARD_WEEK_SIGNED, ActivityTargetType.GUARD_WEEK,
                saved.getId(), "Đã ký chốt lịch gác tuần " + weekStart + " đến " + weekStart.plusDays(6) + ".");
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public void requireWeekOpen(OffsetDateTime shiftStart) {
        LocalDate weekStart = GuardDutyTime.weekStartFor(shiftStart);
        if (signOffRepository.existsByWeekStartDate(weekStart)) {
            throw new ConflictException("Lịch gác tuần đã được ký chốt, không thể thay đổi");
        }
    }

    private List<List<UserAccount>> validateAndLoadTeams(List<GuardTeamRequest> requests) {
        List<Long> ids = requests.stream().flatMap(team -> team.soldierIds().stream()).toList();
        if (new HashSet<>(ids).size() != ids.size()) {
            throw new BusinessException("Một chiến sĩ không được xuất hiện trong nhiều tổ gác");
        }
        Map<Long, UserAccount> users = userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(UserAccount::getId, user -> user));
        if (users.size() != ids.size()) throw new NotFoundException("Có chiến sĩ trong tổ gác không tồn tại");
        List<List<UserAccount>> teams = new ArrayList<>();
        for (GuardTeamRequest request : requests) {
            List<UserAccount> team = request.soldierIds().stream().map(users::get).toList();
            for (UserAccount soldier : team) {
                if (soldier.getRole() != UserRole.SOLDIER || !soldier.isActive()) {
                    throw new BusinessException("Tổ gác chỉ được chứa chiến sĩ đang hoạt động: " + soldier.getFullName());
                }
                if (soldier.getDutyTags().stream().anyMatch(tag -> !tag.isGuardEligible())) {
                    throw new BusinessException("Chiến sĩ đang có nhãn công tác không tham gia trực gác: " + soldier.getFullName());
                }
                if (soldier.getDutyTags().stream().map(tag -> tag.getName().trim().toLowerCase(java.util.Locale.ROOT))
                        .anyMatch(name -> name.equals("bếp") || name.equals("làm việc cho cán bộ")
                                || name.equals("tiểu đội trưởng"))) {
                    throw new BusinessException("Chiến sĩ thuộc nhóm không phân ca gác: " + soldier.getFullName());
                }
            }
            long squadCount = team.stream().map(UserAccount::getSquad).filter(java.util.Objects::nonNull)
                    .map(squad -> squad.getId()).distinct().count();
            boolean hasMissingSquad = team.stream().anyMatch(soldier -> soldier.getSquad() == null);
            if (squadCount > 1 || (hasMissingSquad && squadCount > 0)) {
                throw new BusinessException("Các thành viên trong một tổ gác phải thuộc cùng một tiểu đội");
            }
            teams.add(team);
        }
        return teams;
    }

    private List<UserAccount> validateDailyDutyOfficers(List<Long> requestedIds) {
        if (requestedIds == null || requestedIds.isEmpty()) return List.of();
        if (requestedIds.size() != 7) {
            throw new BusinessException("Phải chọn đủ 7 người trực ban tương ứng 7 ngày trong tuần");
        }
        if (new HashSet<>(requestedIds).size() != 7) {
            throw new BusinessException("Bảy ngày phải được phân công cho 7 người trực ban khác nhau");
        }
        Map<Long, UserAccount> users = userRepository.findAllById(new HashSet<>(requestedIds)).stream()
                .collect(Collectors.toMap(UserAccount::getId, user -> user));
        if (users.size() != new HashSet<>(requestedIds).size()) {
            throw new NotFoundException("Có người trực ban không tồn tại");
        }
        List<UserAccount> officers = requestedIds.stream().map(users::get).toList();
        for (UserAccount officer : officers) {
            if (officer.getRole() != UserRole.SOLDIER || !officer.isActive() || officer.getSquad() == null) {
                throw new BusinessException("Người trực ban phải là chiến sĩ đang hoạt động và đã thuộc tiểu đội");
            }
        }
        return officers;
    }

    private List<PairCandidate> buildPairs(List<List<UserAccount>> teams) {
        List<PairCandidate> pairs = new ArrayList<>();
        for (int teamIndex = 0; teamIndex < teams.size(); teamIndex++) {
            List<UserAccount> team = teams.get(teamIndex);
            for (int first = 0; first < team.size(); first++) {
                for (int second = first + 1; second < team.size(); second++) {
                    pairs.add(new PairCandidate(teamIndex, team.get(first), team.get(second)));
                }
            }
        }
        return pairs;
    }

    private PairCandidate choosePair(List<PairCandidate> pairs, Map<Long, Integer> dailyLoads,
                                     Map<Long, Integer> weeklyLoads, Map<Long, Integer> nightLoads,
                                     Map<Long, Integer> lastNightDays, Set<Long> previousNight,
                                     Set<Long> currentNight, boolean spreadNightAssignments, boolean night,
                                     int day, int slot) {
        List<PairCandidate> eligible = pairs.stream().filter(pair -> pair.members().stream()
                        .allMatch(user -> dailyLoads.getOrDefault(user.getId(), 0) < 2))
                .filter(pair -> !night || pair.members().stream().noneMatch(user -> previousNight.contains(user.getId())))
                .toList();
        List<PairCandidate> preferred = night && spreadNightAssignments ? eligible.stream().filter(pair -> pair.members().stream()
                .noneMatch(user -> currentNight.contains(user.getId()))).toList() : eligible;
        if (night && !spreadNightAssignments && !currentNight.isEmpty()) {
            List<PairCandidate> reusable = eligible.stream().filter(pair -> pair.members().stream()
                    .allMatch(user -> currentNight.contains(user.getId()))).toList();
            if (!reusable.isEmpty()) preferred = reusable;
        }
        if (preferred.isEmpty()) preferred = eligible;
        return preferred.stream()
                .min(Comparator.comparingLong(pair -> score(pair, dailyLoads, weeklyLoads, nightLoads,
                        lastNightDays, night, day, slot)))
                .orElseThrow(() -> new BusinessException("Không thể xếp lịch thỏa các điều kiện của tổ gác. "
                        + "Hãy điều chỉnh thành viên giữa các tổ hoặc bổ sung chiến sĩ."));
    }

    private long score(PairCandidate pair, Map<Long, Integer> daily, Map<Long, Integer> weekly,
                       Map<Long, Integer> nights, Map<Long, Integer> lastNightDays,
                       boolean night, int day, int slot) {
        long score = pair.uses * 20L + pair.teamIndex * 2L;
        for (UserAccount user : pair.members()) {
            score += weekly.getOrDefault(user.getId(), 0) * 100L;
            score += daily.getOrDefault(user.getId(), 0) * 300L;
            if (night) {
                score += nights.getOrDefault(user.getId(), 0) * 250L;
                Integer lastNight = lastNightDays.get(user.getId());
                if (lastNight != null && day - lastNight < 3) score += (3L - day + lastNight) * 1000L;
            }
        }
        return score + Math.floorMod(pair.teamIndex - day - slot, 7);
    }

    private void register(PairCandidate pair, Map<Long, Integer> daily, Map<Long, Integer> weekly,
                          Map<Long, Integer> nights, Map<Long, Integer> lastNightDays,
                          Set<Long> currentNight, boolean night, int day) {
        pair.uses++;
        for (UserAccount user : pair.members()) {
            daily.merge(user.getId(), 1, Integer::sum);
            weekly.merge(user.getId(), 1, Integer::sum);
            if (night) {
                nights.merge(user.getId(), 1, Integer::sum);
                lastNightDays.put(user.getId(), day);
                currentNight.add(user.getId());
            }
        }
    }

    private void addAssignments(GuardShift shift, PairCandidate pair) {
        for (UserAccount user : pair.members()) {
            GuardAssignment assignment = new GuardAssignment();
            assignment.setGuardShift(shift);
            assignment.setSoldier(user);
            assignment.setStatus(GuardAssignmentStatus.ASSIGNED);
            shift.getAssignments().add(assignment);
        }
    }

    private List<GuardShift> weekShifts(LocalDate weekStart) {
        return shiftRepository.findAllByStartAtGreaterThanEqualAndStartAtLessThanOrderByStartAt(
                GuardDutyTime.weekStart(weekStart), GuardDutyTime.weekEndExclusive(weekStart));
    }

    private void validateReadyToSign(List<GuardShift> shifts) {
        if (shifts.size() != 84) throw new BusinessException("Lịch tuần phải có đủ 84 ca trước khi ký chốt");
        Instant now = Instant.now();
        for (GuardShift shift : shifts) {
            if (shift.getStatus() != GuardShiftStatus.PUBLISHED || shift.getEndAt().toInstant().isAfter(now)) {
                throw new BusinessException("Chỉ được ký sau khi toàn bộ ca gác trong tuần đã kết thúc và không bị hủy");
            }
            if (shift.getAssignments().size() != 2 || shift.getAssignments().stream().anyMatch(assignment ->
                    assignment.getStatus() != GuardAssignmentStatus.COMPLETED
                            || assignment.getAcknowledgedAt() == null
                            || assignment.getCompletedAt() == null
                            || assignment.getResultCondition() == null
                            || assignment.getResultContent() == null
                            || assignment.getResultContent().isBlank())) {
                throw new BusinessException("Mỗi ca phải có đủ xác nhận và 2 kết quả thực hiện trước khi ký chốt tuần");
            }
        }
    }

    private void autoCompleteMissingResults(List<GuardShift> shifts) {
        if (shifts.size() != 84) {
            throw new BusinessException("Lịch tuần phải có đủ 84 ca trước khi ký chốt");
        }
        Instant now = Instant.now();
        for (GuardShift shift : shifts) {
            if (shift.getStatus() != GuardShiftStatus.PUBLISHED || shift.getEndAt().toInstant().isAfter(now)) {
                throw new BusinessException("Chỉ được ký sau khi toàn bộ ca gác trong tuần đã kết thúc và không bị hủy");
            }
            if (shift.getAssignments().size() != 2) {
                throw new BusinessException("Mỗi ca phải có đủ 2 chiến sĩ trước khi ký chốt tuần");
            }
        }

        boolean changed = false;
        for (GuardShift shift : shifts) {
            for (GuardAssignment assignment : shift.getAssignments()) {
                boolean missing = assignment.getStatus() != GuardAssignmentStatus.COMPLETED
                        || assignment.getAcknowledgedAt() == null
                        || assignment.getCompletedAt() == null
                        || assignment.getResultCondition() == null
                        || assignment.getResultContent() == null
                        || assignment.getResultContent().isBlank();
                if (!missing) continue;

                if (assignment.getAcknowledgedAt() == null) {
                    assignment.setAcknowledgedAt(shift.getStartAt().toInstant());
                }
                assignment.setStatus(GuardAssignmentStatus.COMPLETED);
                if (assignment.getCompletedAt() == null) {
                    assignment.setCompletedAt(shift.getEndAt().toInstant());
                }
                if (assignment.getResultCondition() == null) {
                    assignment.setResultCondition(GuardResultCondition.NORMAL);
                }
                if (assignment.getResultContent() == null || assignment.getResultContent().isBlank()) {
                    assignment.setResultContent(assignment.getResultCondition() == GuardResultCondition.NORMAL
                            ? "An toàn, bình thường."
                            : "Có tình huống cần Chỉ huy xem lại.");
                }
                changed = true;
            }
        }
        if (changed) shiftRepository.saveAll(shifts);
    }

    private String calculateHash(List<GuardShift> shifts) {
        String canonical = shifts.stream().sorted(Comparator.comparing(GuardShift::getStartAt))
                .map(shift -> shift.getId() + "|" + shift.getStartAt() + "|" + shift.getEndAt() + "|"
                        + shift.getStatus() + "|" + shift.getAssignments().stream()
                        .sorted(Comparator.comparing(item -> item.getSoldier().getId()))
                        .map(item -> item.getSoldier().getId() + ":" + item.getStatus() + ":"
                                + item.getResultCondition() + ":" + item.getResultContent() + ":" + item.getIncidentNote())
                        .collect(Collectors.joining(",")))
                .collect(Collectors.joining("\n"));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonical.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private GuardWeekSignOffResponse toResponse(GuardWeekSignOff signOff) {
        UserAccount user = signOff.getSignedBy();
        return new GuardWeekSignOffResponse(signOff.getWeekStartDate(), signOff.getWeekEndDate(), true,
                new SoldierBrief(user.getId(), user.getUsername(), user.getFullName(), user.getRankOrPosition(), user.isActive()),
                signOff.getSignedAt(), signOff.getDataHash(), signOff.getNote());
    }

    private LocalDate requireMonday(LocalDate date) {
        if (date.getDayOfWeek() != DayOfWeek.MONDAY) throw new BusinessException("Ngày bắt đầu tuần phải là Thứ Hai");
        return date;
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static final class PairCandidate {
        private final int teamIndex;
        private final UserAccount first;
        private final UserAccount second;
        private int uses;

        private PairCandidate(int teamIndex, UserAccount first, UserAccount second) {
            this.teamIndex = teamIndex;
            this.first = first;
            this.second = second;
        }

        private List<UserAccount> members() { return List.of(first, second); }
    }
}
