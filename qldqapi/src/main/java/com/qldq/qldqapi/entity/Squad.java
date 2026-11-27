package com.qldq.qldqapi.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "squads", uniqueConstraints = {
        @UniqueConstraint(name = "uk_squads_code", columnNames = "code"),
        @UniqueConstraint(name = "uk_squads_name", columnNames = "name")
})
public class Squad {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;
}
