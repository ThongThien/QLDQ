package com.qldq.qldqapi.repository;

import com.qldq.qldqapi.entity.PushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {
    Optional<PushSubscription> findByEndpoint(String endpoint);
    Optional<PushSubscription> findByEndpointAndUserId(String endpoint, Long userId);
    List<PushSubscription> findAllByUserIdAndActiveTrue(Long userId);
    long countByUserIdAndActiveTrue(Long userId);
}
