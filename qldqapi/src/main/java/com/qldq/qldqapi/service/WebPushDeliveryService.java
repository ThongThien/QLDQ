package com.qldq.qldqapi.service;

import com.qldq.qldqapi.entity.PushSubscription;
import com.qldq.qldqapi.repository.PushSubscriptionRepository;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import org.apache.http.HttpResponse;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Security;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class WebPushDeliveryService {
    private static final Logger LOGGER = LoggerFactory.getLogger(WebPushDeliveryService.class);

    private final PushSubscriptionRepository repository;
    private final ObjectMapper objectMapper;
    private final String publicKey;
    private final PushService pushClient;
    private final int ttlSeconds;

    public WebPushDeliveryService(
            PushSubscriptionRepository repository,
            ObjectMapper objectMapper,
            @Value("${app.push.vapid-public-key:}") String publicKey,
            @Value("${app.push.vapid-private-key:}") String privateKey,
            @Value("${app.push.vapid-subject:}") String subject,
            @Value("${app.push.ttl-seconds:86400}") int ttlSeconds
    ) {
        this.repository = repository;
        this.objectMapper = objectMapper;
        this.publicKey = publicKey == null ? "" : publicKey.trim();
        this.ttlSeconds = ttlSeconds;
        String privateValue = privateKey == null ? "" : privateKey.trim();
        String subjectValue = subject == null ? "" : subject.trim();
        if (this.publicKey.isBlank() || privateValue.isBlank() || subjectValue.isBlank()) {
            this.pushClient = null;
            LOGGER.info("Web Push is disabled because VAPID configuration is incomplete");
        } else {
            try {
                if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
                    Security.addProvider(new BouncyCastleProvider());
                }
                this.pushClient = new PushService(this.publicKey, privateValue, subjectValue);
            } catch (GeneralSecurityException exception) {
                throw new IllegalStateException("VAPID keys are invalid", exception);
            }
        }
    }

    public boolean isEnabled() {
        return pushClient != null;
    }

    public String getPublicKey() {
        return isEnabled() ? publicKey : "";
    }

    @Async("pushTaskExecutor")
    @Transactional
    public void sendToUser(Long userId, String title, String body, String url, String tag) {
        if (!isEnabled()) return;
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("title", title);
        payload.put("body", body);
        payload.put("url", url);
        payload.put("icon", "/pwa-icon/192");
        payload.put("badge", "/pwa-icon/192");
        payload.put("tag", tag);

        final String json;
        try {
            json = objectMapper.writeValueAsString(payload);
        } catch (Exception exception) {
            LOGGER.warn("Could not serialize Web Push payload for user {}", userId, exception);
            return;
        }

        for (PushSubscription subscription : repository.findAllByUserIdAndActiveTrue(userId)) {
            send(subscription, json);
        }
    }

    private void send(PushSubscription subscription, String payload) {
        try {
            Notification notification = new Notification(subscription.getEndpoint(), subscription.getP256dhKey(),
                    subscription.getAuthKey(), payload.getBytes(StandardCharsets.UTF_8), ttlSeconds);
            HttpResponse response = pushClient.send(notification);
            int status = response.getStatusLine().getStatusCode();
            if (status == 404 || status == 410) {
                subscription.setActive(false);
                repository.save(subscription);
            } else if (status < 200 || status >= 300) {
                LOGGER.warn("Web Push provider returned status {} for subscription {}", status, subscription.getId());
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            LOGGER.warn("Web Push delivery was interrupted for subscription {}", subscription.getId());
        } catch (Exception exception) {
            LOGGER.warn("Web Push delivery failed for subscription {}", subscription.getId(), exception);
        }
    }
}
