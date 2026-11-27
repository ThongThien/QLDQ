package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.PagedResponse;
import com.qldq.qldqapi.dto.SoldierDtos.SoldierResponse;
import com.qldq.qldqapi.dto.SoldierDtos.SoldierCreateRequest;
import com.qldq.qldqapi.dto.SoldierDtos.SoldierUpdateRequest;
import com.qldq.qldqapi.dto.SoldierDtos.SquadResponse;
import com.qldq.qldqapi.dto.SoldierDtos.DutyTagResponse;
import com.qldq.qldqapi.dto.SoldierDtos.DutyTagCreateRequest;
import com.qldq.qldqapi.dto.SoldierDtos.RosterMetadataResponse;
import com.qldq.qldqapi.entity.DutyTag;
import com.qldq.qldqapi.entity.Squad;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.entity.enums.GuardAssignmentStatus;
import com.qldq.qldqapi.entity.enums.UserRole;
import com.qldq.qldqapi.exception.NotFoundException;
import com.qldq.qldqapi.exception.ConflictException;
import com.qldq.qldqapi.repository.GuardAssignmentRepository;
import com.qldq.qldqapi.repository.UserAccountRepository;
import com.qldq.qldqapi.repository.SquadRepository;
import com.qldq.qldqapi.repository.DutyTagRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.LinkedHashSet;

@Service
@Transactional(readOnly = true)
public class SoldierService {
    private final UserAccountRepository userRepository;
    private final GuardAssignmentRepository assignmentRepository;
    private final UserAccessService accessService;
    private final PasswordEncoder passwordEncoder;
    private final SquadRepository squadRepository;
    private final DutyTagRepository dutyTagRepository;

    public SoldierService(
            UserAccountRepository userRepository,
            GuardAssignmentRepository assignmentRepository,
            UserAccessService accessService,
            PasswordEncoder passwordEncoder,
            SquadRepository squadRepository,
            DutyTagRepository dutyTagRepository
    ) {
        this.userRepository = userRepository;
        this.assignmentRepository = assignmentRepository;
        this.accessService = accessService;
        this.passwordEncoder = passwordEncoder;
        this.squadRepository = squadRepository;
        this.dutyTagRepository = dutyTagRepository;
    }

    public PagedResponse<SoldierResponse> search(
            Long actorId, String search, Boolean active, Pageable pageable
    ) {
        accessService.requireCommander(actorId);
        String normalized = search == null || search.isBlank() ? null : search.trim();
        Page<UserAccount> page = userRepository.searchByRole(UserRole.SOLDIER, normalized, active, pageable);
        List<SoldierResponse> content = page.getContent().stream().map(this::toResponse).toList();
        return PagedResponse.from(page, content);
    }

    public SoldierResponse get(Long actorId, Long soldierId) {
        accessService.requireCommander(actorId);
        UserAccount soldier = userRepository.findById(soldierId)
                .filter(user -> user.getRole() == UserRole.SOLDIER)
                .orElseThrow(() -> new NotFoundException("Không tìm thấy chiến sĩ"));
        return toResponse(soldier);
    }

    @Transactional
    public SoldierResponse create(Long actorId, SoldierCreateRequest request) {
        accessService.requireCommander(actorId);
        String username = request.username().trim().toLowerCase();
        if (userRepository.findByUsernameIgnoreCase(username).isPresent()) {
            throw new ConflictException("Tên đăng nhập đã tồn tại");
        }
        UserAccount soldier = new UserAccount();
        soldier.setUsername(username);
        soldier.setPasswordHash(passwordEncoder.encode(request.password()));
        soldier.setFullName(request.fullName().trim());
        soldier.setRole(UserRole.SOLDIER);
        soldier.setRankOrPosition(request.rankOrPosition() == null || request.rankOrPosition().isBlank()
                ? "Chiến sĩ DQTT" : request.rankOrPosition().trim());
        soldier.setActive(request.active() == null || request.active());
        applyOrganization(soldier, request.squadId(), request.dutyTagIds());
        return toResponse(userRepository.save(soldier));
    }

    @Transactional
    public SoldierResponse update(Long actorId, Long soldierId, SoldierUpdateRequest request) {
        accessService.requireCommander(actorId);
        UserAccount soldier = userRepository.findById(soldierId)
                .filter(user -> user.getRole() == UserRole.SOLDIER)
                .orElseThrow(() -> new NotFoundException("Không tìm thấy chiến sĩ"));
        soldier.setFullName(request.fullName().trim());
        soldier.setRankOrPosition(request.rankOrPosition() == null || request.rankOrPosition().isBlank()
                ? "Chiến sĩ DQTT" : request.rankOrPosition().trim());
        soldier.setActive(request.active() == null || request.active());
        if (request.password() != null && !request.password().isBlank()) {
            soldier.setPasswordHash(passwordEncoder.encode(request.password()));
        }
        applyOrganization(soldier, request.squadId(), request.dutyTagIds());
        return toResponse(userRepository.save(soldier));
    }

    public RosterMetadataResponse metadata(Long actorId) {
        accessService.requireCommander(actorId);
        return new RosterMetadataResponse(
                squadRepository.findAllByOrderByDisplayOrderAsc().stream().map(this::squadResponse).toList(),
                dutyTagRepository.findAllByOrderByNameAsc().stream().map(this::tagResponse).toList());
    }

    @Transactional
    public DutyTagResponse createDutyTag(Long actorId, DutyTagCreateRequest request) {
        accessService.requireCommander(actorId);
        String name = request.name().trim();
        if (dutyTagRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Nhãn công tác đã tồn tại");
        }
        DutyTag tag = new DutyTag();
        tag.setName(name);
        tag.setGuardEligible(request.guardEligible() == null || request.guardEligible());
        return tagResponse(dutyTagRepository.save(tag));
    }

    @Transactional
    public DutyTagResponse updateDutyTag(Long actorId, Long tagId, DutyTagCreateRequest request) {
        accessService.requireCommander(actorId);
        DutyTag tag = dutyTagRepository.findById(tagId)
                .orElseThrow(() -> new NotFoundException("Không tìm thấy nhãn công tác"));
        String name = request.name().trim();
        dutyTagRepository.findByNameIgnoreCase(name)
                .filter(existing -> !existing.getId().equals(tagId))
                .ifPresent(existing -> { throw new ConflictException("Nhãn công tác đã tồn tại"); });
        tag.setName(name);
        tag.setGuardEligible(request.guardEligible() == null || request.guardEligible());
        return tagResponse(dutyTagRepository.save(tag));
    }

    private void applyOrganization(UserAccount soldier, Long squadId, List<Long> dutyTagIds) {
        Squad squad = squadId == null ? null : squadRepository.findById(squadId)
                .orElseThrow(() -> new NotFoundException("Không tìm thấy tiểu đội"));
        soldier.setSquad(squad);
        List<Long> ids = dutyTagIds == null ? List.of() : dutyTagIds.stream().distinct().toList();
        List<DutyTag> tags = dutyTagRepository.findAllById(ids);
        if (tags.size() != ids.size()) throw new NotFoundException("Có nhãn công tác không tồn tại");
        soldier.setDutyTags(new LinkedHashSet<>(tags));
    }

    private SoldierResponse toResponse(UserAccount soldier) {
        return new SoldierResponse(
                soldier.getId(), soldier.getUsername(), soldier.getFullName(), soldier.getRole(),
                soldier.getRankOrPosition(), soldier.isActive(),
                soldier.getSquad() == null ? null : squadResponse(soldier.getSquad()),
                soldier.getDutyTags().stream().map(this::tagResponse).toList(),
                soldier.getDutyTags().stream().allMatch(DutyTag::isGuardEligible),
                assignmentRepository.countBySoldierId(soldier.getId()),
                assignmentRepository.countBySoldierIdAndStatus(soldier.getId(), GuardAssignmentStatus.COMPLETED),
                soldier.getCreatedAt(), soldier.getUpdatedAt()
        );
    }

    private SquadResponse squadResponse(Squad squad) {
        return new SquadResponse(squad.getId(), squad.getCode(), squad.getName(), squad.getDisplayOrder());
    }

    private DutyTagResponse tagResponse(DutyTag tag) {
        return new DutyTagResponse(tag.getId(), tag.getName(), tag.isGuardEligible());
    }
}
