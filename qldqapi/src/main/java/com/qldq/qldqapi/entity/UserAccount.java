package com.qldq.qldqapi.entity;

import com.qldq.qldqapi.entity.enums.UserRole;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.LinkedHashSet;
import java.util.Set;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(
        name = "app_users",
        uniqueConstraints = @UniqueConstraint(name = "uk_app_users_username", columnNames = "username"),
        indexes = {
                @Index(name = "idx_app_users_role", columnList = "role"),
                @Index(name = "idx_app_users_active", columnList = "active")
        }
)
public class UserAccount extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String username;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "full_name", nullable = false, length = 150)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role;

    @Column(name = "rank_or_position", length = 100)
    private String rankOrPosition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "squad_id", foreignKey = @ForeignKey(name = "fk_app_users_squad"))
    private Squad squad;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "app_user_duty_tags",
            joinColumns = @JoinColumn(name = "user_id", foreignKey = @ForeignKey(name = "fk_user_duty_tags_user")),
            inverseJoinColumns = @JoinColumn(name = "duty_tag_id", foreignKey = @ForeignKey(name = "fk_user_duty_tags_tag")),
            uniqueConstraints = @UniqueConstraint(name = "uk_user_duty_tag", columnNames = {"user_id", "duty_tag_id"}))
    @OrderBy("name asc")
    private Set<DutyTag> dutyTags = new LinkedHashSet<>();

    @Column(nullable = false)
    private boolean active = true;
}
