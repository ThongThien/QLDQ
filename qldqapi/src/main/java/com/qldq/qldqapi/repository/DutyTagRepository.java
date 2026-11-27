package com.qldq.qldqapi.repository;

import com.qldq.qldqapi.entity.DutyTag;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DutyTagRepository extends JpaRepository<DutyTag, Long> {
    List<DutyTag> findAllByOrderByNameAsc();
    boolean existsByNameIgnoreCase(String name);
    Optional<DutyTag> findByNameIgnoreCase(String name);
}
