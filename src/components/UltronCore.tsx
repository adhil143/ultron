"use client";

import { useEffect, useRef } from "react";
import type { CoreMode } from "@/types/ultron";

interface UltronCoreProps {
  mode: CoreMode;
  audioLevel: number; // 0..1
  onClick?: () => void;
}

const MODE_LABELS: Record<CoreMode, { title: string; color: string }> = {
  idle: { title: "STANDBY", color: "text-zinc-400" },
  wake: { title: "WAKE RADAR ARMED // SAY 'HEY ULTRON'", color: "text-[#00e5ff]" },
  listening: { title: "LISTENING TO BOSS...", color: "text-[#ff3046]" },
  thinking: { title: "PROCESSING NEURAL MATRIX...", color: "text-[#00e5ff]" },
  speaking: { title: "TRANSMITTING VOICE...", color: "text-[#ff3046]" },
  meeting: { title: "MEETING CAPTURE ACTIVE", color: "text-amber-400" },
};

export function UltronCore({ mode, audioLevel, onClick }: UltronCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(mode);
  const levelRef = useRef(audioLevel);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 260;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const currentMode = modeRef.current;
      const level = levelRef.current;

      const speed =
        currentMode === "thinking"
          ? 0.08
          : currentMode === "speaking"
          ? 0.065
          : currentMode === "listening"
          ? 0.05
          : 0.02;
      phase += speed;

      const boost =
        currentMode === "speaking"
          ? level * 22
          : currentMode === "listening"
          ? 9 + Math.sin(phase * 3.5) * 6
          : currentMode === "meeting"
          ? 6 + Math.sin(phase * 2.5) * 4
          : Math.sin(phase) * 2.5;

      // Ambient red/cyan core halo
      const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118 + boost);
      if (currentMode === "wake" || currentMode === "thinking") {
        halo.addColorStop(0, "rgba(255, 48, 70, 0.92)");
        halo.addColorStop(0.35, "rgba(255, 48, 70, 0.45)");
        halo.addColorStop(0.68, "rgba(0, 229, 255, 0.22)");
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        halo.addColorStop(0, "rgba(255, 70, 90, 0.98)");
        halo.addColorStop(0.35, "rgba(255, 48, 70, 0.52)");
        halo.addColorStop(0.7, "rgba(255, 48, 70, 0.14)");
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 118 + boost, 0, Math.PI * 2);
      ctx.fill();

      // Reactive radial waveform ring when speaking or listening
      const bars = 48;
      const baseRadius = 64 + boost * 0.35;
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 + phase * 0.4;
        const wave =
          currentMode === "speaking"
            ? (0.35 + level * 1.4) *
              (8 + Math.sin(i * 0.9 + phase * 4.5) * 10 + Math.cos(i * 1.7 - phase * 3) * 6)
            : currentMode === "listening"
            ? 6 + Math.sin(i * 1.2 + phase * 5) * 6
            : currentMode === "thinking"
            ? 4 + Math.sin(i * 2 + phase * 6) * 4
            : 2.5 + Math.sin(i + phase * 2) * 1.5;

        const r1 = baseRadius;
        const r2 = baseRadius + Math.max(2, wave);
        ctx.strokeStyle =
          i % 4 === 0
            ? "rgba(0, 229, 255, 0.8)"
            : "rgba(255, 48, 70, 0.9)";
        ctx.lineWidth = i % 4 === 0 ? 2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
        ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
        ctx.stroke();
      }

      // Inner crimson core orb
      const orbRadius = 38 + boost * 0.4;
      const orbGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, orbRadius);
      orbGrad.addColorStop(0, "#ffffff");
      orbGrad.addColorStop(0.22, "#ff8b97");
      orbGrad.addColorStop(0.6, "#ff3046");
      orbGrad.addColorStop(1, "rgba(180, 12, 32, 0.85)");
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius, 0, Math.PI * 2);
      ctx.fill();

      // Inner dark geometric iris lines
      ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius * 0.58, phase, phase + Math.PI * 1.2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(0, 229, 255, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 86, -phase * 1.2, -phase * 1.2 + Math.PI * 0.65);
      ctx.stroke();

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const badge = MODE_LABELS[mode];

  return (
    <div className="flex flex-col items-center select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label="Ultron Core"
        className="relative flex h-[260px] w-[260px] items-center justify-center rounded-full focus:outline-none group cursor-pointer"
      >
        {/* Outer rotating cyan HUD ring */}
        <div
          className={`absolute inset-2 rounded-full border border-dashed border-[#00e5ff]/35 ${
            mode === "thinking" ? "animate-spin-reverse" : "animate-spin-slow"
          }`}
        />
        {/* Secondary red pulse ring */}
        {(mode === "listening" || mode === "speaking") && (
          <div className="absolute inset-6 rounded-full border-2 border-[#ff3046]/70 animate-pulse-ring" />
        )}
        {/* Static precision reticle ring */}
        <div className="absolute inset-7 rounded-full border border-[#ff3046]/30 shadow-[0_0_35px_rgba(255,48,70,0.22)]" />

        <canvas
          ref={canvasRef}
          className="relative z-10 h-[260px] w-[260px] transition-transform duration-200 group-hover:scale-[1.02]"
        />
      </button>

      <div className="mt-1 flex items-center gap-2 font-mono text-[11px] tracking-[0.22em]">
        <span
          className={`h-2 w-2 rounded-full ${
            mode === "idle"
              ? "bg-zinc-600"
              : mode === "wake" || mode === "thinking"
              ? "bg-[#00e5ff] animate-pulse shadow-[0_0_8px_#00e5ff]"
              : "bg-[#ff3046] animate-pulse shadow-[0_0_8px_#ff3046]"
          }`}
        />
        <span className={badge.color}>{badge.title}</span>
      </div>
    </div>
  );
}

