package com.qldq.qldqapi.service;

import com.qldq.qldqapi.dto.PushDtos.PushStatusResponse;
import com.qldq.qldqapi.dto.PushDtos.PushSubscriptionRequest;
import com.qldq.qldqapi.dto.PushDtos.PushSubscriptionResponse;
import com.qldq.qldqapi.entity.PushSubscription;
import com.qldq.qldqapi.entity.UserAccount;
import com.qldq.qldqapi.exception.BusinessException;
import com.qldq.qldqapi.repository.PushSubscriptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;

@Service
@Transactional
public class PushSubscriptionService {
    private final PushSubscriptionRepository repository;
    private final UserAccessService accessService;
    private final WebPushDeliveryService deliveryService;

    public PushSubscriptionService(
            PushSubscriptionRepository repository,
            UserAccessService accessService,
            WebPushDeliveryService deliveryService
    ) {
        this.repository = repository;
        this.accessService = accessService;
        this.deliveryService = deliveryService;
    }

    @Transactional(readOnly = true)
    public PushStatusResponse status(Long actorId) {
        accessService.requireActiveUser(actorId);
        return new PushStatusResponse(deliveryService.isEnabled(), deliveryService.getPublicKey(),
                repository.countByUserIdAndActiveTrue(actorId));
    }

    public PushSubscriptionResponse subscribe(Long actorId, PushSubscriptionRequest request, String userAgent) {
        if (!deliveryService.isEnabled()) {
            throw new BusinessException("Web Push chưa được cấu hình VAPID trên Backend");
        }
        validateEndpoint(request.endpoint());
        UserAccount user = accessService.requireActiveUser(actorId);
        PushSubscription subscription = repository.findByEndpoint(request.endpoint()).orElseGet(PushSubscription::new);
        subscription.setUser(user);
        subscription.setEndpoint(request.endpoint());
        subscription.setP256dhKey(request.keys().p256dh());
        subscription.setAuthKey(request.keys().auth());
        subscription.setDeviceName(abbreviate(userAgent, 300));
        subscription.setActive(true);
        repository.save(subscription);
        return new PushSubscriptionResponse(true, repository.countByUserIdAndActiveTrue(actorId));
    }

    public PushSubscriptionResponse unsubscribe(Long actorId, String endpoint) {
        accessService.requireActiveUser(actorId);
        repository.findByEndpointAndUserId(endpoint, actorId).ifPresent(repository::delete);
        return new PushSubscriptionResponse(false, repository.countByUserIdAndActiveTrue(actorId));
    }

    public void sendTest(Long actorId) {
        accessService.requireCommander(actorId);
        deliveryService.sendToUser(actorId, "Thông báo thử nghiệm",
                "Thiết bị đã kết nối thành công với hệ thống thông báo.", "/", "push-test");
    }

    private static void validateEndpoint(String endpoint) {
        try {
            URI uri = URI.create(endpoint);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new BusinessException("Endpoint Web Push phải là địa chỉ HTTPS hợp lệ");
            }
        } catch (IllegalArgumentException exception) {
            throw new BusinessException("Endpoint Web Push không hợp lệ");
        }
    }

    private static String abbreviate(String value, int maxLength) {
        if (value == null || value.isBlank()) return null;
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
