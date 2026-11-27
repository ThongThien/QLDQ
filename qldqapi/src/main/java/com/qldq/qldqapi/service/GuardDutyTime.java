package com.qldq.qldqapi.service;

import com.qldq.qldqapi.config.BusinessTime;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;

/** Quy ước một ngày trực kéo dài từ 07:00 đến 07:00 ngày kế tiếp. */
public final class GuardDutyTime {
    public static final LocalTime DUTY_DAY_START = LocalTime.of(7, 0);

    private GuardDutyTime() {
    }

    public static ZonedDateTime slotStart(LocalDate dutyDate, LocalTime slotTime) {
        LocalDate calendarDate = slotTime.isBefore(DUTY_DAY_START) ? dutyDate.plusDays(1) : dutyDate;
        return calendarDate.atTime(slotTime).atZone(BusinessTime.ZONE_ID);
    }

    public static OffsetDateTime weekStart(LocalDate monday) {
        return monday.atTime(DUTY_DAY_START).atZone(BusinessTime.ZONE_ID).toOffsetDateTime();
    }

    public static OffsetDateTime weekEndExclusive(LocalDate monday) {
        return weekStart(monday.plusDays(7));
    }

    public static LocalDate dutyDate(OffsetDateTime instant) {
        ZonedDateTime local = instant.toInstant().atZone(BusinessTime.ZONE_ID);
        return dutyDate(local);
    }

    public static LocalDate dutyDate(ZonedDateTime local) {
        return local.toLocalTime().isBefore(DUTY_DAY_START)
                ? local.toLocalDate().minusDays(1)
                : local.toLocalDate();
    }

    public static LocalDate weekStartFor(OffsetDateTime instant) {
        return dutyDate(instant).with(TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
    }
}
