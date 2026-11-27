import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { GuardGenerationMonitor } from "./guard-generation-monitor";
import { WriteProgressMonitor } from "./write-progress-monitor";

const roboto = localFont({
  src: [
    { path: "./fonts/Roboto-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/Roboto-Bold.ttf", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-roboto",
});

export const metadata: Metadata = {
  title: "Quản lý Trung đội Dân quân | Ban CHQS phường Bắc Cam Ranh",
  description: "Hệ thống quản lý quân số, lịch công tác, địa bàn và nhiệm vụ của Ban CHQS Phường Bắc Cam Ranh.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/pwa-icon/192?v=logo-v2",
    apple: "/pwa-icon/192?v=logo-v2",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "QL Dân quân",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f477a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="vi" className={roboto.variable} suppressHydrationWarning><body>{children}<GuardGenerationMonitor/><WriteProgressMonitor/></body></html>;
}
