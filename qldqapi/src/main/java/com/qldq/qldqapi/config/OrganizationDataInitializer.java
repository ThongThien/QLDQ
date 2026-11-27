package com.qldq.qldqapi.config;

import com.qldq.qldqapi.entity.DutyTag;
import com.qldq.qldqapi.entity.Squad;
import com.qldq.qldqapi.repository.DutyTagRepository;
import com.qldq.qldqapi.repository.SquadRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@Order(10)
public class OrganizationDataInitializer implements ApplicationRunner {
    private final SquadRepository squadRepository;
    private final DutyTagRepository dutyTagRepository;

    public OrganizationDataInitializer(SquadRepository squadRepository, DutyTagRepository dutyTagRepository) {
        this.squadRepository = squadRepository;
        this.dutyTagRepository = dutyTagRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (squadRepository.count() == 0) {
            for (int number = 1; number <= 3; number++) {
                Squad squad = new Squad();
                squad.setCode("A" + number);
                squad.setName("Tiểu đội " + number);
                squad.setDisplayOrder(number);
                squadRepository.save(squad);
            }
        }
        createTagIfMissing("Tiểu đội trưởng", true);
        createTagIfMissing("Làm việc cho cán bộ", false);
        createTagIfMissing("Bếp", false);
        createTagIfMissing("Dân quân bình thường", true);
        createTagIfMissing("Nhiệm vụ khác", false);
    }

    private void createTagIfMissing(String name, boolean guardEligible) {
        if (dutyTagRepository.existsByNameIgnoreCase(name)) return;
        DutyTag tag = new DutyTag();
        tag.setName(name);
        tag.setGuardEligible(guardEligible);
        dutyTagRepository.save(tag);
    }
}
