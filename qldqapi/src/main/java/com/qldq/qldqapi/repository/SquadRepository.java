package com.qldq.qldqapi.repository;

import com.qldq.qldqapi.entity.Squad;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SquadRepository extends JpaRepository<Squad, Long> {
    List<Squad> findAllByOrderByDisplayOrderAsc();
}
