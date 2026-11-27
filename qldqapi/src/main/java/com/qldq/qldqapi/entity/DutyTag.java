package com.qldq.qldqapi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "duty_tags", uniqueConstraints = @UniqueConstraint(name = "uk_duty_tags_name", columnNames = "name"))
public class DutyTag extends AuditableEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(name = "guard_eligible", nullable = false)
    private boolean guardEligible = true;
}
