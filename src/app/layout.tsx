import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "ULTRON // Personal Voice AI",
  description:
    "Futuristic personal voice AI assistant with Gemini 2.5 Flash, ElevenLabs streaming TTS, memory, Google Calendar, and YouTube intelligence.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ULTRON",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="dark h-full antialiased"
    >
      <body className="min-h-full bg-black text-zinc-100 font-sans selection:bg-[#ff3046]/30 selection:text-white">
        <div className="fixed inset-0 pointer-events-none hud-grid z-0" />
        <div className="fixed inset-0 pointer-events-none hud-scanlines z-0 opacity-60" />
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            background:
              "radial-gradient(circle at 50% 25%, rgba(255,48,70,0.09) 0%, rgba(0,229,255,0.04) 40%, rgba(0,0,0,0.95) 78%)",
          }}
        />
        <ServiceWorkerRegister />
        <div className="relative z-10 min-h-screen flex flex-col">{children}</div>
      </body>
    </html>
  );
}
