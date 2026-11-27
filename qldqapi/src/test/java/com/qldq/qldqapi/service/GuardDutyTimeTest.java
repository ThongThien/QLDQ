package com.qldq.qldqapi.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class GuardDutyTimeTest {
    @Test
    void earlyMorningSlotBelongsToPreviousDutyDate() {
        LocalDate sunday = LocalDate.of(2026, 11, 22);
        OffsetDateTime start = GuardDutyTime.slotStart(sunday, LocalTime.of(1, 0)).toOffsetDateTime();

        assertThat(start.toLocalDate()).isEqualTo(LocalDate.of(2026, 11, 23));
        assertThat(GuardDutyTime.dutyDate(start)).isEqualTo(sunday);
        assertThat(GuardDutyTime.weekStartFor(start)).isEqualTo(LocalDate.of(2026, 11, 16));
    }

    @Test
    void operationalWeekRunsFromMondaySevenToNextMondaySeven() {
        LocalDate monday = LocalDate.of(2026, 11, 16);

        assertThat(GuardDutyTime.weekStart(monday).toLocalTime()).isEqualTo(LocalTime.of(7, 0));
        assertThat(GuardDutyTime.weekEndExclusive(monday).toLocalDate()).isEqualTo(LocalDate.of(2026, 11, 23));
        assertThat(GuardDutyTime.weekEndExclusive(monday).toLocalTime()).isEqualTo(LocalTime.of(7, 0));
    }
}
