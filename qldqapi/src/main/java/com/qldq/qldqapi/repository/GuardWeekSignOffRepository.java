package com.qldq.qldqapi.repository;

import com.qldq.qldqapi.entity.GuardWeekSignOff;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface GuardWeekSignOffRepository extends JpaRepository<GuardWeekSignOff, Long> {
    Optional<GuardWeekSignOff> findByWeekStartDate(LocalDate weekStartDate);
    boolean existsByWeekStartDate(LocalDate weekStartDate);
}
