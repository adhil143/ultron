"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FileText,
  Mic,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { MeetingSummaryResult } from "@/types/ultron";

interface MeetingModePanelProps {
  open: boolean;
  isRecording: boolean;
  transcript: string;
  interimText: string;
  summarizing: boolean;
  summary: MeetingSummaryResult | null;
  error: string | null;
  onTranscriptChange: (value: string) => void;
  onStartRecording: () => void;
  onStopAndSummarize: () => void;
  onClose: () => void;
}

export function MeetingModePanel({
  open,
  isRecording,
  transcript,
  interimText,
  summarizing,
  summary,
  error,
  onTranscriptChange,
  onStartRecording,
  onStopAndSummarize,
  onClose,
}: MeetingModePanelProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    if (!summary) return;
    const text = `${summary.title}\n\nSummary:\n${summary.summary}\n\nAction Items:\n${summary.actionItems
      .map((a) => `- ${a}`)
      .join("\n")}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-zinc-950 shadow-[0_0_50px_rgba(245,158,11,0.18)]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isRecording
                  ? "bg-[#ff3046] animate-ping"
                  : "bg-amber-400"
              }`}
            />
            <div>
              <p className="font-mono text-[10px] tracking-[0.25em] text-amber-400">
                MEETING INTELLIGENCE MODE
              </p>
              <h2
                className="text-base font-bold tracking-wider text-white"
                style={{ fontFamily: "var(--font-orbitron)" }}
              >
                LIVE TRANSCRIPT &amp; ACTION ITEMS
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close meeting mode"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 p-3.5">
            <p className="text-xs text-zinc-400">
              Put your call on speaker or speak naturally. Ultron captures the transcript and saves the summary &amp; action items directly to Memory.
            </p>
            <div className="flex items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={onStartRecording}
                  disabled={summarizing}
                  className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold tracking-wider text-white shadow-[0_0_20px_rgba(255,48,70,0.4)] hover:bg-[#ff4559] disabled:opacity-50 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>{transcript ? "RESUME LISTENING" : "START LISTENING"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopAndSummarize}
                  className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2 text-xs font-semibold tracking-wider text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>END &amp; SUMMARIZE</span>
                </button>
              )}

              {!isRecording && transcript.trim().length > 10 && (
                <button
                  type="button"
                  onClick={onStopAndSummarize}
                  disabled={summarizing}
                  className="flex items-center gap-1.5 rounded-xl border border-[#00e5ff]/50 bg-[#00e5ff]/15 px-3.5 py-2 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/25 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>SUMMARIZE NOW</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[10px] tracking-widest text-zinc-400">
              TRANSCRIPT BUFFER (EDITABLE)
            </label>
            <textarea
              value={
                interimText
                  ? `${transcript}${transcript ? " " : ""}[listening: ${interimText}]`
                  : transcript
              }
              onChange={(e) => onTranscriptChange(e.target.value)}
              rows={6}
              readOnly={isRecording}
              placeholder="Live speech transcript appears here... or paste meeting notes to summarize."
              className="w-full rounded-xl border border-white/15 bg-black/80 p-3 text-sm text-zinc-200 placeholder-zinc-600 focus:border-[#00e5ff] focus:outline-none"
            />
          </div>

          {summarizing && (
            <div className="flex items-center gap-3 rounded-xl border border-[#00e5ff]/30 bg-[#00e5ff]/10 p-3.5 text-xs text-[#00e5ff]">
              <div className="h-4 w-4 rounded-full border-2 border-[#00e5ff] border-t-transparent animate-spin" />
              <span>Distilling decisions, action items, and saving to Ultron Memory...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 p-3.5 text-xs text-[#ff8b97]">
              {error}
            </div>
          )}

          {summary && (
            <div className="space-y-3 rounded-xl border border-emerald-400/30 bg-black/80 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-mono text-xs font-semibold tracking-wider">
                    SAVED TO MEMORY // {summary.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white cursor-pointer"
                >
                  <FileText className="h-3 w-3" />
                  <span>{copied ? "Copied!" : "Copy"}</span>
                </button>
              </div>

              <p className="text-sm leading-relaxed text-zinc-200">{summary.summary}</p>

              {summary.decisions.length > 0 && (
                <div>
                  <h4 className="mb-1 font-mono text-[10px] tracking-widest text-[#00e5ff]">
                    KEY DECISIONS
                  </h4>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-300">
                    {summary.decisions.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.actionItems.length > 0 && (
                <div>
                  <h4 className="mb-1 font-mono text-[10px] tracking-widest text-[#ff3046]">
                    ACTION ITEMS
                  </h4>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-200">
                    {summary.actionItems.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

