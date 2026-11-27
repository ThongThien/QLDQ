"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "./api-client";

function decodeApplicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replaceAll("-", "+").replaceAll("_", "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function requestBody(subscription: PushSubscription) {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error("Trình duyệt không cung cấp đủ khóa đăng ký thông báo.");
  }
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

export function PushNotificationToggle() {
  const [available, setAvailable] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [unsupportedHint, setUnsupportedHint] = useState("Cần HTTPS và trình duyệt hỗ trợ Web Push.");

  useEffect(() => {
    let active = true;
    async function initialize() {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches
        || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
      const browserSupported = window.isSecureContext
        && "serviceWorker" in navigator
        && "PushManager" in window
        && "Notification" in window
        && (!isIOS || isStandalone);
      if (!active) return;
      if (!window.isSecureContext) setUnsupportedHint("Cần mở ứng dụng bằng HTTPS để nhận thông báo điện thoại.");
      else if (isIOS && !isStandalone) setUnsupportedHint("Trên iPhone, hãy cài Web App vào Màn hình chính rồi mở từ biểu tượng ứng dụng.");
      setAvailable(browserSupported);
      if (!browserSupported) return;
      try {
        const status = await api.push.status();
        if (!active) return;
        setConfigured(status.supported);
        setPublicKey(status.publicKey);
        if (!status.supported) return;
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        const current = await registration.pushManager.getSubscription();
        if (current) {
          await api.push.subscribe(requestBody(current));
          if (active) setSubscribed(true);
        }
      } catch (cause) {
        if (active && !(cause instanceof ApiError && cause.status === 401)) {
          setMessage(cause instanceof Error ? cause.message : "Không thể kiểm tra thông báo điện thoại.");
        }
      }
    }
    queueMicrotask(() => void initialize());
    return () => { active = false; };
  }, []);

  async function enable() {
    if (busy || !publicKey) return;
    setBusy(true); setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage(permission === "denied"
          ? "Thông báo đang bị chặn. Hãy bật lại trong cài đặt trình duyệt."
          : "Bạn chưa cho phép nhận thông báo.");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const current = await registration.pushManager.getSubscription();
      const subscription = current ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(publicKey),
      });
      await api.push.subscribe(requestBody(subscription));
      setSubscribed(true);
      setMessage("Đã bật thông báo trên thiết bị này.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Không thể bật thông báo trên thiết bị.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api.push.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setMessage("Đã tắt thông báo trên thiết bị này.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Không thể tắt thông báo trên thiết bị.");
    } finally {
      setBusy(false);
    }
  }

  if (!available) return <div className="push-toggle unavailable"><span>Thông báo điện thoại</span><small>{unsupportedHint}</small></div>;
  if (!configured) return <div className="push-toggle unavailable"><span>Thông báo điện thoại</span><small>Backend chưa cấu hình khóa VAPID.</small></div>;

  return <div className="push-toggle">
    <div><span>Thông báo điện thoại</span><small>{subscribed ? "Đang bật trên thiết bị này" : "Nhận lịch và nhắc nhiệm vụ khi đóng web"}</small></div>
    <button type="button" className={subscribed ? "enabled" : ""} disabled={busy} onClick={() => void (subscribed ? disable() : enable())} aria-pressed={subscribed}>
      {busy ? "Đang xử lý" : subscribed ? "Đang bật" : "Bật"}
    </button>
    {message && <p role="status">{message}</p>}
  </div>;
}
