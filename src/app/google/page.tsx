"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  LogOut,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  ThumbsUp,
  Video,
} from "lucide-react";
import { HudNav } from "@/components/HudNav";
import { loadMemories, selectRelevantMemories } from "@/lib/memory-client";
import type {
  CalendarEventItem,
  CommentReplyDraft,
  GoogleAuthStatus,
  HealthStatus,
  VideoIdeaSuggestion,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

export default function GoogleHubPage() {
  const [health, setHealth] = useState<HealthStatus | undefined>(undefined);
  const [status, setStatus] = useState<GoogleAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [calLoading, setCalLoading] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evStart, setEvStart] = useState("");
  const [evDuration, setEvDuration] = useState("30");
  const [creatingEvent, setCreatingEvent] = useState(false);

  // YouTube state
  const [ytLoading, setYtLoading] = useState(false);
  const [channel, setChannel] = useState<YouTubeChannelStats | null>(null);
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [comments, setComments] = useState<YouTubeCommentItem[]>([]);

  // YouTube AI drafts & ideas
  const [aiLoading, setAiLoading] = useState(false);
  const [ideas, setIdeas] = useState<VideoIdeaSuggestion[]>([]);
  const [drafts, setDrafts] = useState<CommentReplyDraft[]>([]);
  const [postingId, setPostingId] = useState<string | null>(null);

  const loadCalendar = useCallback(async () => {
    setCalLoading(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch(`/api/google/calendar?tz=${encodeURIComponent(tz)}`);
      const data = (await res.json()) as { events?: CalendarEventItem[]; error?: string };
      if (res.ok && data.events) {
        setEvents(data.events);
      } else if (data.error) {
        setBannerError(data.error);
      }
    } catch {
      // ignore
    } finally {
      setCalLoading(false);
    }
  }, []);

  const loadYouTube = useCallback(async () => {
    setYtLoading(true);
    try {
      const res = await fetch("/api/google/youtube");
      const data = (await res.json()) as {
        channel?: YouTubeChannelStats | null;
        videos?: YouTubeVideoItem[];
        comments?: YouTubeCommentItem[];
        error?: string;
      };
      if (res.ok) {
        setChannel(data.channel ?? null);
        setVideos(data.videos ?? []);
        setComments(data.comments ?? []);
      } else if (data.error) {
        setBannerError(data.error);
      }
    } catch {
      // ignore
    } finally {
      setYtLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoadingStatus(true);
    const err = new URLSearchParams(window.location.search).get("error");
    setBannerError(err ? `Google OAuth notice: ${err}` : null);
    try {
      const [hRes, sRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/auth/google/status"),
      ]);
      if (hRes.ok) setHealth((await hRes.json()) as HealthStatus);
      if (sRes.ok) {
        const s = (await sRes.json()) as GoogleAuthStatus;
        setStatus(s);
        if (s.connected) {
          if (s.hasCalendarRead) void loadCalendar();
          if (s.hasYouTubeRead) void loadYouTube();
        }
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [loadCalendar, loadYouTube]);

  useEffect(() => {
    void Promise.resolve().then(() => refreshAll());
  }, [refreshAll]);

  const handleDisconnect = async () => {
    await fetch("/api/auth/google/logout", { method: "POST" });
    setEvents([]);
    setChannel(null);
    setVideos([]);
    setComments([]);
    setIdeas([]);
    setDrafts([]);
    await refreshAll();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evStart) return;
    setCreatingEvent(true);
    setBannerError(null);
    try {
      const start = new Date(evStart);
      const end = new Date(start.getTime() + Number(evDuration) * 60_000);
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch("/api/google/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timezone,
          intent: {
            action: "create_event",
            summary: evTitle.trim(),
            startIso: start.toISOString(),
            endIso: end.toISOString(),
          },
        }),
      });
      const data = (await res.json()) as {
        event?: CalendarEventItem;
        error?: string;
        needsScopeUpgrade?: string;
      };
      if (!res.ok) {
        if (data.needsScopeUpgrade) {
          window.location.assign(
            new URL(
              "/api/auth/google?scopeMode=calendar_write&returnTo=/google",
              window.location.origin
            ).toString()
          );
          return;
        }
        throw new Error(data.error || "Failed to create event.");
      }
      setEvTitle("");
      setEvStart("");
      await loadCalendar();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Calendar creation failed.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleGenerateYouTubeAI = async () => {
    setAiLoading(true);
    setBannerError(null);
    try {
      const memories = selectRelevantMemories(
        "youtube channel video ideas goals audience",
        loadMemories(),
        12
      );
      const res = await fetch("/api/google/youtube/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, videos, comments, memories }),
      });
      const data = (await res.json()) as {
        videoIdeas?: VideoIdeaSuggestion[];
        commentReplyDrafts?: CommentReplyDraft[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to generate AI suggestions.");
      setIdeas(data.videoIdeas ?? []);
      setDrafts(data.commentReplyDrafts ?? []);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "YouTube AI error.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAndPostReply = async (draft: CommentReplyDraft) => {
    setPostingId(draft.commentId);
    setBannerError(null);
    try {
      const res = await fetch("/api/google/youtube/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId: draft.commentId,
          text: draft.draftReply,
          approved: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        needsScopeUpgrade?: string;
      };
      if (!res.ok) {
        if (data.needsScopeUpgrade === "youtube_write") {
          window.location.assign(
            new URL(
              "/api/auth/google?scopeMode=youtube_write&returnTo=/google",
              window.location.origin
            ).toString()
          );
          return;
        }
        throw new Error(data.error || "Failed to post reply.");
      }
      setDrafts((prev) =>
        prev.map((d) =>
          d.commentId === draft.commentId ? { ...d, status: "posted" } : d
        )
      );
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Reply post failed.");
    } finally {
      setPostingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <HudNav
        geminiReady={health?.gemini}
        elevenLabsReady={health?.elevenlabs}
        googleConnected={status?.connected}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6">
        {/* Header & Auth Card */}
        <section className="rounded-2xl border border-white/10 bg-zinc-950/85 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] tracking-[0.25em] text-[#00e5ff]">
                GOOGLE WORKSPACE &amp; YOUTUBE UPLINK
              </p>
              <h1
                className="text-2xl font-bold tracking-wider text-white"
                style={{ fontFamily: "var(--font-orbitron)" }}
              >
                GOOGLE COMMAND HUB
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                Starts with <span className="text-[#00e5ff]">read-only scopes</span>{" "}
                (YouTube + Calendar). Write permissions are requested only when you approve.
              </p>
            </div>

            {!loadingStatus && (
              <div className="flex flex-wrap items-center gap-2">
                {!status?.configured ? (
                  <span className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    Add GOOGLE_CLIENT_ID &amp; GOOGLE_CLIENT_SECRET in .env.local
                  </span>
                ) : !status.connected ? (
                  <a
                    href="/api/auth/google?scopeMode=readonly&returnTo=/google"
                    className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-4 py-2.5 text-xs font-semibold tracking-wider text-white shadow-[0_0_25px_rgba(255,48,70,0.4)] hover:bg-[#ff4559]"
                  >
                    <Shield className="h-4 w-4" />
                    <span>SIGN IN WITH GOOGLE (READ-ONLY)</span>
                  </a>
                ) : (
                  <>
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>{status.email || status.name || "Connected"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 hover:text-[#ff3046] cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Scope Badges + Incremental Upgrade Controls */}
          {status?.connected && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
              <ScopeBadge label="Calendar Read" active={status.hasCalendarRead} />
              <ScopeBadge label="YouTube Read" active={status.hasYouTubeRead} />
              {status.hasCalendarWrite ? (
                <ScopeBadge label="Calendar Write" active />
              ) : (
                <a
                  href="/api/auth/google?scopeMode=calendar_write&returnTo=/google"
                  className="rounded-full border border-[#00e5ff]/40 bg-[#00e5ff]/10 px-3 py-1 font-mono text-[10px] text-[#00e5ff] hover:bg-[#00e5ff]/20"
                >
                  + Grant Calendar Write
                </a>
              )}
              {status.hasYouTubeWrite ? (
                <ScopeBadge label="YouTube Reply Write" active />
              ) : (
                <a
                  href="/api/auth/google?scopeMode=youtube_write&returnTo=/google"
                  className="rounded-full border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-1 font-mono text-[10px] text-[#ff8b97] hover:bg-[#ff3046]/20"
                >
                  + Grant YouTube Reply Access
                </a>
              )}
            </div>
          )}

          {bannerError && (
            <div className="mt-4 rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-2.5 text-xs text-[#ff8b97]">
              {bannerError}
            </div>
          )}
        </section>

        {status?.connected && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Google Calendar Section */}
            <section className="rounded-2xl border border-[#00e5ff]/25 bg-zinc-950/80 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#00e5ff]" />
                  <h2
                    className="text-base font-bold tracking-wider text-white"
                    style={{ fontFamily: "var(--font-orbitron)" }}
                  >
                    TODAY&apos;S CALENDAR
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void loadCalendar()}
                  disabled={calLoading}
                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label="Refresh calendar"
                >
                  <RefreshCw className={`h-4 w-4 ${calLoading ? "animate-spin" : ""}`} />
                </button>
              </div>

              <div className="space-y-2">
                {events.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-black/50 p-4 text-xs text-zinc-500">
                    No events scheduled for today, Boss.
                  </p>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5"
                    >
                      <div>
                        <div className="text-sm font-medium text-white">
                          {ev.summary}
                        </div>
                        <div className="font-mono text-[11px] text-[#00e5ff]">
                          {ev.isAllDay
                            ? "All Day"
                            : `${new Date(ev.start).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })} – ${new Date(ev.end).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`}
                        </div>
                      </div>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-400 hover:text-[#00e5ff]"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Create Event Form */}
              <form
                onSubmit={handleCreateEvent}
                className="space-y-2.5 border-t border-white/10 pt-4"
              >
                <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
                  <CalendarPlus className="h-3.5 w-3.5 text-[#00e5ff]" />
                  <span>QUICK SCHEDULE (OR ASK ULTRON BY VOICE)</span>
                </div>
                <input
                  type="text"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Meeting title..."
                  required
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#00e5ff] focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="datetime-local"
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    required
                    className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-[#00e5ff] focus:outline-none"
                  />
                  <select
                    value={evDuration}
                    onChange={(e) => setEvDuration(e.target.value)}
                    className="rounded-xl border border-white/15 bg-black px-2.5 py-2 text-xs text-zinc-200"
                  >
                    <option value="30">30m</option>
                    <option value="60">1h</option>
                    <option value="90">1.5h</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={creatingEvent}
                  className="w-full rounded-xl bg-[#00e5ff] py-2 text-xs font-semibold tracking-wider text-black hover:bg-[#49eeff] disabled:opacity-50 cursor-pointer"
                >
                  {status.hasCalendarWrite
                    ? creatingEvent
                      ? "SCHEDULING..."
                      : "CREATE EVENT"
                    : "AUTHORIZE CALENDAR WRITE & CREATE"}
                </button>
              </form>
            </section>

            {/* YouTube Channel Stats & Latest Videos */}
            <section className="rounded-2xl border border-[#ff3046]/25 bg-zinc-950/80 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Video className="h-5 w-5 text-[#ff3046]" />
                  <h2
                    className="text-base font-bold tracking-wider text-white"
                    style={{ fontFamily: "var(--font-orbitron)" }}
                  >
                    YOUTUBE STUDIO LINK
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void loadYouTube()}
                  disabled={ytLoading}
                  className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label="Refresh YouTube"
                >
                  <RefreshCw className={`h-4 w-4 ${ytLoading ? "animate-spin" : ""}`} />
                </button>
              </div>

              {channel ? (
                <>
                  <div className="rounded-xl border border-white/10 bg-black/60 p-3.5">
                    <div className="text-sm font-semibold text-white">
                      {channel.title}
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                      <StatBox
                        label="SUBSCRIBERS"
                        value={Number(channel.subscriberCount).toLocaleString()}
                      />
                      <StatBox
                        label="TOTAL VIEWS"
                        value={Number(channel.viewCount).toLocaleString()}
                      />
                      <StatBox
                        label="VIDEOS"
                        value={Number(channel.videoCount).toLocaleString()}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono text-[10px] tracking-widest text-zinc-500">
                      LATEST UPLOADS
                    </p>
                    {videos.slice(0, 4).map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs"
                      >
                        <div className="truncate font-medium text-zinc-200">
                          {v.title}
                        </div>
                        <div className="shrink-0 font-mono text-[10px] text-zinc-400">
                          {Number(v.viewCount).toLocaleString()} views
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="rounded-xl border border-white/10 bg-black/50 p-4 text-xs text-zinc-500">
                  {ytLoading
                    ? "Loading channel stats..."
                    : "No YouTube channel found on this Google account."}
                </p>
              )}

              <button
                type="button"
                onClick={handleGenerateYouTubeAI}
                disabled={aiLoading || (!channel && videos.length === 0)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff3046] py-2.5 text-xs font-semibold tracking-wider text-white shadow-[0_0_20px_rgba(255,48,70,0.35)] hover:bg-[#ff4559] disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {aiLoading
                    ? "ULTRON ANALYZING..."
                    : "SUGGEST VIDEO IDEAS & DRAFT REPLIES"}
                </span>
              </button>
            </section>
          </div>
        )}

        {/* AI Video Ideas & Approval-Gated Comment Reply Drafts */}
        {status?.connected && (ideas.length > 0 || drafts.length > 0 || comments.length > 0) && (
          <section className="grid gap-6 lg:grid-cols-2">
            {/* Video Ideas */}
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-5 space-y-3">
              <h3 className="font-mono text-xs tracking-widest text-[#00e5ff]">
                AI VIDEO IDEAS &amp; TITLES
              </h3>
              {ideas.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Click &ldquo;Suggest Video Ideas &amp; Draft Replies&rdquo; above to generate tailored video titles.
                </p>
              ) : (
                ideas.map((idea, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-black/60 p-3.5 space-y-1"
                  >
                    <div className="text-sm font-semibold text-white">
                      {idea.title}
                    </div>
                    <div className="text-xs text-[#00e5ff]">Hook: {idea.hook}</div>
                    <div className="text-xs text-zinc-400">{idea.angle}</div>
                  </div>
                ))
              )}
            </div>

            {/* Comment Reply Drafts (Require Approval) */}
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs tracking-widest text-[#ff3046]">
                  COMMENT REPLY DRAFTS (BOSS APPROVAL REQUIRED)
                </h3>
              </div>

              {drafts.length > 0 ? (
                drafts.map((draft) => (
                  <div
                    key={draft.commentId}
                    className="rounded-xl border border-white/10 bg-black/60 p-3.5 space-y-2"
                  >
                    <div className="text-xs text-zinc-400">
                      <span className="font-semibold text-zinc-200">
                        {draft.authorName}
                      </span>
                      : &ldquo;{draft.originalComment}&rdquo;
                    </div>

                    <textarea
                      value={draft.draftReply}
                      disabled={draft.status === "posted"}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d) =>
                            d.commentId === draft.commentId
                              ? { ...d, draftReply: e.target.value }
                              : d
                          )
                        )
                      }
                      rows={2}
                      className="w-full rounded-lg border border-white/15 bg-zinc-950 p-2 text-xs text-white focus:border-[#00e5ff] focus:outline-none"
                    />

                    <div className="flex items-center justify-between">
                      {draft.status === "posted" ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approved &amp; Posted</span>
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={postingId === draft.commentId}
                            onClick={() => void handleApproveAndPostReply(draft)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00e5ff] px-3 py-1 text-[11px] font-semibold text-black hover:bg-[#49eeff] disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            <span>
                              {status.hasYouTubeWrite
                                ? postingId === draft.commentId
                                  ? "Posting..."
                                  : "Approve & Post"
                                : "Authorize & Post"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDrafts((prev) =>
                                prev.filter((d) => d.commentId !== draft.commentId)
                              )
                            }
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="space-y-2">
                  {comments.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-white/10 bg-black/50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-zinc-400">
                        <span className="flex items-center gap-1 font-medium text-zinc-200">
                          <MessageSquare className="h-3 w-3 text-[#00e5ff]" />
                          {c.authorDisplayName}
                        </span>
                        <span className="flex items-center gap-1 font-mono text-[10px]">
                          <ThumbsUp className="h-3 w-3" />
                          {c.likeCount}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-300">{c.textOriginal}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function ScopeBadge({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
        active
          ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300"
          : "border-white/10 bg-zinc-900 text-zinc-500"
      }`}
    >
      {active ? "✓ " : ""}
      {label}
    </span>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-zinc-950 p-2">
      <div className="font-mono text-sm font-bold text-white">{value}</div>
      <div className="font-mono text-[9px] text-zinc-500">{label}</div>
    </div>
  );
}
