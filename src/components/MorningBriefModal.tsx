"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Plus,
  RefreshCw,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
  Video,
} from "lucide-react";
import type { MorningBriefResult } from "@/types/ultron";

interface MorningBriefModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  brief: MorningBriefResult | null;
  watchlist: string[];
  isSpeaking: boolean;
  onUpdateWatchlist: (next: string[]) => void;
  onRefresh: () => void;
  onSpeak: (text: string) => void;
  onStopSpeak: () => void;
  onClose: () => void;
}

export function MorningBriefModal({
  open,
  loading,
  error,
  brief,
  watchlist,
  isSpeaking,
  onUpdateWatchlist,
  onRefresh,
  onSpeak,
  onStopSpeak,
  onClose,
}: MorningBriefModalProps) {
  const [tickerInput, setTickerInput] = useState("");

  if (!open) return null;

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tickerInput.trim().toUpperCase();
    if (!cleaned) return;
    if (!watchlist.includes(cleaned)) {
      onUpdateWatchlist([...watchlist, cleaned]);
    }
    setTickerInput("");
  };

  const handleRemoveTicker = (ticker: string) => {
    onUpdateWatchlist(watchlist.filter((t) => t !== ticker));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#ff3046]/40 bg-zinc-950 shadow-[0_0_50px_rgba(255,48,70,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.25em] text-[#00e5ff]">
              PRE-MARKET TACTICAL BRIEF
            </p>
            <h2
              className="text-lg font-bold tracking-wider text-white"
              style={{ fontFamily: "var(--font-orbitron)" }}
            >
              {brief?.greeting ?? "MORNING BRIEF"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {brief && (
              <button
                type="button"
                onClick={() =>
                  isSpeaking ? onStopSpeak() : onSpeak(brief.spokenScript)
                }
                className="flex items-center gap-1.5 rounded-lg border border-[#00e5ff]/40 bg-[#00e5ff]/10 px-3 py-1.5 text-xs font-medium text-[#00e5ff] hover:bg-[#00e5ff]/20 transition-colors cursor-pointer"
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Close morning brief"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Mandatory Disclaimer */}
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-mono tracking-wide">
              General info, not investment advice
            </span>
          </div>

          {/* Watchlist Editor */}
          <div className="rounded-xl border border-white/10 bg-black/60 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] tracking-wider text-zinc-400">
                STOCK WATCHLIST
              </span>
              <form onSubmit={handleAddTicker} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value)}
                  placeholder="Add ticker (e.g. INFY.NS)"
                  className="w-40 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1 text-xs text-white placeholder-zinc-500 focus:border-[#00e5ff] focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-lg border border-[#00e5ff]/40 bg-[#00e5ff]/10 px-2.5 py-1 text-xs text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {watchlist.map((ticker) => (
                <span
                  key={ticker}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900 px-2.5 py-1 font-mono text-xs text-zinc-200"
                >
                  <span>{ticker}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTicker(ticker)}
                    className="text-zinc-500 hover:text-[#ff3046] cursor-pointer"
                    aria-label={`Remove ${ticker}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="h-10 w-10 rounded-full border-2 border-[#ff3046] border-t-transparent animate-spin" />
              <p className="font-mono text-xs tracking-widest text-zinc-400">
                SCANNING CALENDAR, YOUTUBE & GOOGLE SEARCH GROUNDING...
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 p-4 text-sm text-[#ff8b97]">
              {error}
            </div>
          )}

          {brief && !loading && (
            <>
              {/* Calendar + YouTube Summary Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#00e5ff]/25 bg-black/70 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#00e5ff]">
                    <Calendar className="h-4 w-4" />
                    <span>TODAY&apos;S CALENDAR</span>
                  </div>
                  <p className="text-xs text-zinc-300">{brief.calendarSummary}</p>
                  {brief.calendarEvents.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5">
                      {brief.calendarEvents.slice(0, 4).map((ev) => (
                        <li
                          key={ev.id}
                          className="rounded-lg border border-white/10 bg-zinc-900/70 px-2.5 py-1.5 text-xs text-zinc-200"
                        >
                          <div className="font-medium">{ev.summary}</div>
                          <div className="font-mono text-[10px] text-zinc-400">
                            {new Date(ev.start).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-[#ff3046]/25 bg-black/70 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#ff3046]">
                    <Video className="h-4 w-4" />
                    <span>YOUTUBE TELEMETRY</span>
                  </div>
                  <p className="text-xs text-zinc-300">{brief.youtubeSummary}</p>
                  {brief.youtubeStats && (
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-white/10 bg-zinc-900/70 p-2">
                        <div className="font-mono text-xs font-bold text-white">
                          {Number(brief.youtubeStats.subscriberCount).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-zinc-500">SUBS</div>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-zinc-900/70 p-2">
                        <div className="font-mono text-xs font-bold text-white">
                          {Number(brief.youtubeStats.viewCount).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-zinc-500">VIEWS</div>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-zinc-900/70 p-2">
                        <div className="font-mono text-xs font-bold text-white">
                          {Number(brief.youtubeStats.videoCount).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-zinc-500">VIDEOS</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Market Brief */}
              <div className="rounded-xl border border-white/10 bg-black/70 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-400">
                    <TrendingUp className="h-4 w-4" />
                    <span>WATCHLIST MARKET INTELLIGENCE</span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500">
                    Google Search Grounded
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                  {brief.marketBrief}
                </div>

                {brief.sources.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <p className="mb-2 font-mono text-[10px] tracking-wider text-zinc-500">
                      GROUNDING SOURCES
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {brief.sources.slice(0, 6).map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-zinc-900 px-2.5 py-1 text-[11px] text-[#00e5ff] hover:border-[#00e5ff]/50"
                        >
                          <span className="max-w-[180px] truncate">{src.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <p className="text-center font-mono text-[11px] text-amber-300/90">
                {brief.disclaimer}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
