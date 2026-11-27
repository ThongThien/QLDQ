package com.qldq.qldqapi.config;

import com.qldq.qldqapi.entity.enums.ActivityAction;
import com.qldq.qldqapi.entity.enums.ActivityTargetType;
import com.qldq.qldqapi.entity.enums.LeaveRequestStatus;
import com.qldq.qldqapi.entity.enums.NotificationReferenceType;
import com.qldq.qldqapi.entity.enums.NotificationType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Hibernate can create enum CHECK constraints but does not reliably expand an
 * existing PostgreSQL constraint when a Java enum receives a new value. Keep
 * the small set of business enum constraints compatible on application start.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DatabaseEnumConstraintInitializer implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(DatabaseEnumConstraintInitializer.class);

    private final JdbcTemplate jdbcTemplate;

    public DatabaseEnumConstraintInitializer(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        reconcile("notifications", "type", "ck_notifications_type_values", NotificationType.values());
        reconcile("notifications", "reference_type", "ck_notifications_reference_type_values",
                NotificationReferenceType.values());
        reconcile("activity_logs", "action", "ck_activity_logs_action_values", ActivityAction.values());
        reconcile("activity_logs", "target_type", "ck_activity_logs_target_type_values",
                ActivityTargetType.values());
        reconcile("leave_requests", "status", "ck_leave_requests_status_values", LeaveRequestStatus.values());
        LOGGER.info("PostgreSQL enum CHECK constraints are synchronized");
    }

    private void reconcile(String table, String column, String constraint, Enum<?>[] values) {
        List<CheckConstraint> existingConstraints = jdbcTemplate.query("""
                select distinct constraint_info.conname, pg_get_constraintdef(constraint_info.oid) as definition
                from pg_constraint constraint_info
                join pg_class table_info on table_info.oid = constraint_info.conrelid
                join pg_namespace schema_info on schema_info.oid = table_info.relnamespace
                join unnest(constraint_info.conkey) as constrained_column(attnum) on true
                join pg_attribute attribute_info
                  on attribute_info.attrelid = table_info.oid
                 and attribute_info.attnum = constrained_column.attnum
                where constraint_info.contype = 'c'
                  and schema_info.nspname = current_schema()
                  and table_info.relname = ?
                  and attribute_info.attname = ?
                """, (resultSet, rowNumber) -> new CheckConstraint(
                        resultSet.getString("conname"), resultSet.getString("definition")), table, column);

        boolean alreadyCompatible = !existingConstraints.isEmpty()
                && Arrays.stream(values).allMatch(value -> existingConstraints.stream()
                .anyMatch(check -> check.definition().contains("'" + value.name() + "'")));
        if (alreadyCompatible) return;

        existingConstraints.forEach(check -> jdbcTemplate.execute(
                "alter table " + identifier(table) + " drop constraint " + identifier(check.name())));

        String allowedValues = Arrays.stream(values)
                .map(value -> "'" + value.name().replace("'", "''") + "'")
                .collect(Collectors.joining(","));
        jdbcTemplate.execute("alter table " + identifier(table)
                + " add constraint " + identifier(constraint)
                + " check (" + identifier(column) + " in (" + allowedValues + "))");
    }

    private String identifier(String value) {
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    private record CheckConstraint(String name, String definition) {
    }
}
