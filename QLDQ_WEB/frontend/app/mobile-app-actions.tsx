"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const subscribeEnvironment = () => () => undefined;
const getStandaloneSnapshot = () => window.matchMedia("(display-mode: standalone)").matches
  || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
const getIOSSnapshot = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const getServerSnapshot = () => false;

function InstallIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14"/></svg>;
}

function ShareIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.5-4.4M8.2 13.2l7.5 4.4"/></svg>;
}

export function MobileAppActions({ embedded = false }: { embedded?: boolean }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(false);
  const [notice, setNotice] = useState("");
  const [showGuide, setShowGuide] = useState(false);
  const isIOS = useSyncExternalStore(subscribeEnvironment, getIOSSnapshot, getServerSnapshot);
  const isStandalone = useSyncExternalStore(subscribeEnvironment, getStandaloneSnapshot, getServerSnapshot);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setAppInstalled(true);
      setNotice("Đã cài ứng dụng vào thiết bị.");
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setNotice("Đang thêm ứng dụng vào màn hình chính...");
      setInstallPrompt(null);
      return;
    }
    setShowGuide(true);
  }

  async function shareApp() {
    const shareData = {
      title: "Quản lý Trung đội Dân quân",
      text: "Mở ứng dụng quản lý Trung đội Dân quân thường trực.",
      url: window.location.origin,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(shareData.url);
      setNotice("Đã sao chép liên kết ứng dụng.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNotice("Không thể chia sẻ. Hãy sao chép địa chỉ trên trình duyệt.");
    }
  }

  return <>
    <div className={`mobile-app-actions ${embedded ? "mobile-app-actions-embedded" : ""}`} aria-label="Cài đặt và chia sẻ ứng dụng">
      {!isStandalone && !appInstalled && <button type="button" onClick={() => void installApp()}><InstallIcon/><span>Cài ứng dụng</span></button>}
      <button type="button" onClick={() => void shareApp()}><ShareIcon/><span>Chia sẻ</span></button>
    </div>
    {showGuide && <div className="pwa-guide-layer" role="dialog" aria-modal="true" aria-labelledby="pwa-guide-title">
      <button className="pwa-guide-backdrop" onClick={() => setShowGuide(false)} aria-label="Đóng hướng dẫn"/>
      <section className="pwa-guide">
        <button className="pwa-guide-close" onClick={() => setShowGuide(false)} aria-label="Đóng">×</button>
        <div className="pwa-guide-logo"><Image src="/static/logo.jpg" width={56} height={56} alt="Logo Ban CHQS phường Bắc Cam Ranh"/></div>
        <h2 id="pwa-guide-title">Cài ứng dụng trên điện thoại</h2>
        {isIOS ? <ol>
          <li>Mở trang này bằng <strong>Safari</strong>.</li>
          <li>Nhấn nút <strong>Chia sẻ</strong> ở thanh công cụ.</li>
          <li>Chọn <strong>Thêm vào Màn hình chính</strong>, sau đó nhấn Thêm.</li>
        </ol> : <ol>
          <li>Mở trang bằng Chrome hoặc trình duyệt mặc định.</li>
          <li>Mở menu trình duyệt và chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.</li>
          <li>Xác nhận để tạo biểu tượng ứng dụng trên điện thoại.</li>
        </ol>}
        <p>Ứng dụng vẫn sử dụng chung tài khoản và dữ liệu của website.</p>
        <button className="pwa-guide-done" onClick={() => setShowGuide(false)}>Đã hiểu</button>
      </section>
    </div>}
    {notice && <div className="pwa-notice" role="status">{notice}</div>}
  </>;
}
