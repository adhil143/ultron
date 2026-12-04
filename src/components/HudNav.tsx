"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brain, Cpu, Globe } from "lucide-react";

interface HudNavProps {
  googleConnected?: boolean;
  geminiReady?: boolean;
  elevenLabsReady?: boolean;
}

export function HudNav({
  googleConnected,
  geminiReady,
  elevenLabsReady,
}: HudNavProps) {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "CORE", icon: Cpu },
    { href: "/memory", label: "MEMORY", icon: Brain },
    { href: "/google", label: "GOOGLE", icon: Globe },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-black/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ff3046] opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ff3046] shadow-[0_0_12px_#ff3046]" />
          </span>
          <span
            className="text-lg font-bold tracking-[0.22em] text-white group-hover:text-[#ff3046] transition-colors"
            style={{ fontFamily: "var(--font-orbitron)" }}
          >
            ULTRON
          </span>
          <span className="hidden sm:inline-block rounded border border-[#00e5ff]/30 bg-[#00e5ff]/10 px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-[#00e5ff]">
            MK-IV
          </span>
        </Link>

        <nav className="flex items-center gap-1 rounded-full border border-white/10 bg-zinc-950/90 p-1">
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium tracking-wider transition-all ${
                  active
                    ? "bg-[#ff3046]/20 text-white border border-[#ff3046]/60 shadow-[0_0_15px_rgba(255,48,70,0.3)]"
                    : "text-zinc-400 hover:text-white border border-transparent"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 font-mono text-[10px]">
          <StatusDot label="AI" active={geminiReady} />
          <StatusDot label="TTS" active={elevenLabsReady} />
          <StatusDot label="G-LINK" active={googleConnected} cyan />
        </div>
      </div>
    </header>
  );
}

function StatusDot({
  label,
  active,
  cyan,
}: {
  label: string;
  active?: boolean;
  cyan?: boolean;
}) {
  if (active === undefined) return null;
  const color = active
    ? cyan
      ? "bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]"
      : "bg-emerald-400 shadow-[0_0_8px_#34d399]"
    : "bg-zinc-600";

  return (
    <span className="flex items-center gap-1.5 rounded border border-white/10 bg-zinc-950 px-2 py-1 text-zinc-300">
      <span className={`h-1.5 w-1.5 rounded-full ${color}`} />
      <span>{label}</span>
    </span>
  );
}

