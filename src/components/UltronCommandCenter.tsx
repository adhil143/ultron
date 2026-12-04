"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Brain,
  CalendarPlus,
  Ear,
  Mic,
  MicOff,
  Radio,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { HudNav } from "@/components/HudNav";
import { MeetingModePanel } from "@/components/MeetingModePanel";
import { MorningBriefModal } from "@/components/MorningBriefModal";
import { UltronCore } from "@/components/UltronCore";
import {
  addOrMergeMemories,
  loadChatHistory,
  loadMemories,
  loadWatchlist,
  saveChatHistory,
  saveWatchlist,
  selectRelevantMemories,
} from "@/lib/memory-client";
import type {
  CalendarEventItem,
  CalendarIntent,
  ChatMessage,
  CoreMode,
  GoogleAuthStatus,
  HealthStatus,
  MeetingSummaryResult,
  MemoryItem,
  MorningBriefResult,
} from "@/types/ultron";

const WAKE_REGEX = /\b(?:hey|ok|okay|hi)?\s*(?:ultron|altron|altran|electron)\b[,:\s]*/i;

export function UltronCommandCenter() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [speechLang, setSpeechLang] = useState<"en-IN" | "en-US" | "hi-IN">("en-IN");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [coreMode, setCoreMode] = useState<CoreMode>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus | undefined>(undefined);
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus | null>(null);

  // Morning Brief state
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [briefData, setBriefData] = useState<MorningBriefResult | null>(null);

  // Meeting Mode state
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [meetingRecording, setMeetingRecording] = useState(false);
  const [meetingTranscript, setMeetingTranscript] = useState("");
  const [meetingInterim, setMeetingInterim] = useState("");
  const [meetingSummarizing, setMeetingSummarizing] = useState(false);
  const [meetingSummary, setMeetingSummary] = useState<MeetingSummaryResult | null>(null);
  const [meetingError, setMeetingError] = useState<string | null>(null);

  // Refs for audio & speech lifecycle
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const meetingRecRef = useRef<SpeechRecognition | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafAudioRef = useRef<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const coreModeRef = useRef<CoreMode>(coreMode);
  const wakeEnabledRef = useRef<boolean>(wakeEnabled);
  const meetingRecordingRef = useRef<boolean>(meetingRecording);
  const speechLangRef = useRef(speechLang);
  const memoriesRef = useRef(memories);
  const messagesRef = useRef(messages);

  useEffect(() => {
    coreModeRef.current = coreMode;
  }, [coreMode]);
  useEffect(() => {
    wakeEnabledRef.current = wakeEnabled;
  }, [wakeEnabled]);
  useEffect(() => {
    meetingRecordingRef.current = meetingRecording;
  }, [meetingRecording]);
  useEffect(() => {
    speechLangRef.current = speechLang;
  }, [speechLang]);
  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Hydrate client state + fetch health/google status
  useEffect(() => {
    queueMicrotask(() => {
      setMemories(loadMemories());
      setWatchlist(loadWatchlist());
      setMessages(loadChatHistory());
    });

    fetch("/api/health")
      .then((r) => r.json())
      .then((data: HealthStatus) => setHealth(data))
      .catch(() => {});

    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((data: GoogleAuthStatus) => setGoogleStatus(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const stopAudioPlayback = useCallback(() => {
    if (rafAudioRef.current) {
      cancelAnimationFrame(rafAudioRef.current);
      rafAudioRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = "";
      audioElRef.current = null;
    }
    setAudioLevel(0);
    if (coreModeRef.current === "speaking") {
      setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
    }
  }, []);

  const stopSpeechRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  // ElevenLabs Streaming TTS playback + reactive core amplitude
  const speakWithUltron = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      stopAudioPlayback();
      stopSpeechRecognition();
      setCoreMode("speaking");

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (!res.ok || !res.body) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          setStatusBanner(
            errPayload.error || "ElevenLabs TTS unavailable — check API key & voice ID."
          );
          setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
          return;
        }

        const audio = new Audio();
        audio.crossOrigin = "anonymous";
        audioElRef.current = audio;

        const canStreamMSE =
          typeof window !== "undefined" &&
          typeof MediaSource !== "undefined" &&
          MediaSource.isTypeSupported("audio/mpeg");

        let objectUrl = "";

        if (canStreamMSE && res.body) {
          const mediaSource = new MediaSource();
          objectUrl = URL.createObjectURL(mediaSource);
          audio.src = objectUrl;

          mediaSource.addEventListener(
            "sourceopen",
            async () => {
              try {
                const sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg");
                const reader = res.body!.getReader();
                const queue: Uint8Array[] = [];
                let streamDone = false;

                const appendNext = () => {
                  if (sourceBuffer.updating) return;
                  if (queue.length > 0) {
                    const next = queue.shift()!;
                    const copy = new Uint8Array(next.byteLength);
                    copy.set(next);
                    sourceBuffer.appendBuffer(copy.buffer);
                  } else if (streamDone && mediaSource.readyState === "open") {
                    try {
                      mediaSource.endOfStream();
                    } catch {
                      // ignore
                    }
                  }
                };

                sourceBuffer.addEventListener("updateend", appendNext);

                while (true) {
                  const { done, value } = await reader.read();
                  if (done) {
                    streamDone = true;
                    appendNext();
                    break;
                  }
                  if (value) {
                    queue.push(value);
                    appendNext();
                  }
                }
              } catch {
                // ignore MSE chunking errors
              }
            },
            { once: true }
          );
        } else {
          // iOS Safari / fallback path
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          audio.src = objectUrl;
        }

        // Attach Web Audio Analyser for real-time Core reactivity
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            if (!audioCtxRef.current) {
              audioCtxRef.current = new AudioCtx();
            }
            const ctx = audioCtxRef.current;
            if (ctx.state === "suspended") {
              await ctx.resume();
            }
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);
            analyser.connect(ctx.destination);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (!audioElRef.current) return;
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
              const avg = sum / (dataArray.length * 255);
              setAudioLevel(Math.min(1, avg * 2.2));
              rafAudioRef.current = requestAnimationFrame(tick);
            };
            rafAudioRef.current = requestAnimationFrame(tick);
          }
        } catch {
          // Fallback animated pulse if analyser blocked
          const tickFallback = () => {
            if (!audioElRef.current) return;
            setAudioLevel(0.35 + Math.random() * 0.45);
            rafAudioRef.current = requestAnimationFrame(tickFallback);
          };
          rafAudioRef.current = requestAnimationFrame(tickFallback);
        }

        audio.onended = () => {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          stopAudioPlayback();
        };

        audio.onerror = () => {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          stopAudioPlayback();
        };

        await audio.play();
      } catch {
        stopAudioPlayback();
      }
    },
    [stopAudioPlayback, stopSpeechRecognition]
  );

  // Send message to Ultron Brain (/api/chat)
  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      setStatusBanner(null);
      setInputText("");
      setInterimTranscript("");
      stopAudioPlayback();

      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      saveChatHistory(nextHistory);
      setCoreMode("thinking");

      try {
        const relevantMemories = selectRelevantMemories(text, memoriesRef.current, 18);
        const timezone =
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            memories: relevantMemories,
            timezone,
            nowIso: new Date().toISOString(),
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          language?: "en" | "hinglish";
          extractedMemories?: Array<{
            category: MemoryItem["category"];
            content: string;
          }>;
          calendarCreated?: CalendarEventItem;
          pendingCalendarIntent?: CalendarIntent;
          needsCalendarWriteScope?: boolean;
          error?: string;
        };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || "Ultron neural link failed.");
        }

        let savedLabels: string[] = [];
        if (data.extractedMemories && data.extractedMemories.length > 0) {
          const merged = addOrMergeMemories(
            memoriesRef.current,
            data.extractedMemories.map((m) => ({ ...m, source: "auto" }))
          );
          setMemories(merged.updated);
          savedLabels = merged.addedLabels;
        }

        const assistantMsg: ChatMessage = {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: data.reply,
          timestamp: new Date().toISOString(),
          language: data.language,
          memoriesSaved: savedLabels.length > 0 ? savedLabels : undefined,
          calendarCreated: data.calendarCreated,
          pendingCalendarIntent: data.pendingCalendarIntent,
          needsCalendarWriteScope: data.needsCalendarWriteScope,
        };

        const finalHistory = [...nextHistory, assistantMsg];
        setMessages(finalHistory);
        saveChatHistory(finalHistory);

        if (voiceEnabled) {
          await speakWithUltron(data.reply);
        } else {
          setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
        }
      } catch (err) {
        const errText = err instanceof Error ? err.message : "Transmission error.";
        setStatusBanner(errText);
        setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
      }
    },
    [speakWithUltron, stopAudioPlayback, voiceEnabled]
  );

  // Confirm a pending calendar event from chat
  const confirmPendingCalendar = async (msgId: string, intent: CalendarIntent) => {
    try {
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch("/api/google/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent, timezone }),
      });
      const data = (await res.json()) as {
        event?: CalendarEventItem;
        error?: string;
        needsScopeUpgrade?: string;
      };
      if (!res.ok) {
        if (data.needsScopeUpgrade === "calendar_write") {
          window.location.assign(
            new URL(
              "/api/auth/google?scopeMode=calendar_write&returnTo=/",
              window.location.origin
            ).toString()
          );
          return;
        }
        setStatusBanner(data.error || "Could not schedule calendar event.");
        return;
      }

      if (data.event) {
        const updated = messages.map((m) =>
          m.id === msgId
            ? {
                ...m,
                calendarCreated: data.event,
                pendingCalendarIntent: undefined,
                needsCalendarWriteScope: false,
              }
            : m
        );
        setMessages(updated);
        saveChatHistory(updated);
      }
    } catch {
      setStatusBanner("Failed to create calendar event.");
    }
  };

  // Start single-command microphone listening
  const startCommandListening = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusBanner(
        "Web Speech API not supported in this browser. Use Chrome/Edge or type below, Boss."
      );
      return;
    }

    stopAudioPlayback();
    stopSpeechRecognition();

    const rec = new SpeechRec();
    rec.lang = speechLangRef.current;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalText = "";

    rec.onstart = () => {
      setCoreMode("listening");
      setInterimTranscript("");
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += `${chunk} `;
        } else {
          interim += chunk;
        }
      }
      setInterimTranscript((finalText + interim).trim());
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setStatusBanner(`Mic error: ${event.error}`);
      }
    };

    rec.onend = () => {
      recognitionRef.current = null;
      const cleaned = finalText.replace(WAKE_REGEX, "").trim();
      setInterimTranscript("");
      if (cleaned) {
        void sendMessage(cleaned);
      } else {
        setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
    }
  }, [sendMessage, stopAudioPlayback, stopSpeechRecognition]);

  // Continuous Wake Phrase ("Hey Ultron") engine when app is open
  useEffect(() => {
    if (
      !wakeEnabled ||
      meetingRecording ||
      coreMode === "listening" ||
      coreMode === "thinking" ||
      coreMode === "speaking"
    ) {
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      return;
    }

    let cancelled = false;
    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onstart = () => {
      if (!cancelled) setCoreMode("wake");
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      if (cancelled) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0].transcript.trim();
        if (WAKE_REGEX.test(transcript)) {
          const afterWake = transcript.replace(WAKE_REGEX, "").trim();
          if (res.isFinal && afterWake.length > 2) {
            cancelled = true;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            void sendMessage(afterWake);
            return;
          } else if (!afterWake) {
            // Wake phrase heard alone -> switch to active command listening
            cancelled = true;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            setTimeout(() => startCommandListening(), 150);
            return;
          }
        }
      }
    };

    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setWakeEnabled(false);
        setStatusBanner("Microphone permission denied for wake radar.");
      }
    };

    rec.onend = () => {
      if (!cancelled && wakeEnabledRef.current && coreModeRef.current === "wake") {
        setTimeout(() => {
          if (!cancelled && wakeEnabledRef.current) {
            try {
              rec.start();
            } catch {
              // ignore restart race
            }
          }
        }, 350);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore
    }

    return () => {
      cancelled = true;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    };
  }, [wakeEnabled, speechLang, coreMode, meetingRecording, sendMessage, startCommandListening]);

  // Big Mic button toggle
  const handleMicToggle = () => {
    if (coreMode === "listening") {
      recognitionRef.current?.stop();
      return;
    }
    if (coreMode === "speaking") {
      stopAudioPlayback();
    }
    startCommandListening();
  };

  // Morning Brief trigger
  const runMorningBrief = async () => {
    setBriefOpen(true);
    setBriefLoading(true);
    setBriefError(null);

    try {
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const relevant = selectRelevantMemories("morning brief stocks goals", memories, 15);
      const res = await fetch("/api/morning-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlist,
          memories: relevant,
          timezone,
        }),
      });
      const data = (await res.json()) as MorningBriefResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to compile Morning Brief.");
      }
      setBriefData(data);
      if (voiceEnabled && data.spokenScript) {
        void speakWithUltron(data.spokenScript);
      }
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : "Morning Brief failed.");
    } finally {
      setBriefLoading(false);
    }
  };

  // Meeting Mode controls
  const startMeetingRecording = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMeetingError(
        "Web Speech API not available in this browser. Paste meeting notes in the transcript box below and click Summarize Now."
      );
      return;
    }

    stopAudioPlayback();
    stopSpeechRecognition();
    setMeetingError(null);
    setMeetingSummary(null);
    setMeetingRecording(true);
    setCoreMode("meeting");

    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      let finals = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finals += `${chunk.trim()} `;
        } else {
          interim += chunk;
        }
      }
      if (finals) {
        setMeetingTranscript((prev) => `${prev}${prev ? " " : ""}${finals.trim()}`);
      }
      setMeetingInterim(interim);
    };

    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      if (ev.error !== "no-speech" && ev.error !== "aborted") {
        setMeetingError(`Meeting mic error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      if (meetingRecordingRef.current) {
        setTimeout(() => {
          if (meetingRecordingRef.current) {
            try {
              rec.start();
            } catch {
              // ignore
            }
          }
        }, 250);
      }
    };

    meetingRecRef.current = rec;
    try {
      rec.start();
    } catch {
      setMeetingRecording(false);
    }
  };

  const stopAndSummarizeMeeting = async () => {
    setMeetingRecording(false);
    setMeetingInterim("");
    if (meetingRecRef.current) {
      meetingRecRef.current.onend = null;
      try {
        meetingRecRef.current.stop();
      } catch {
        // ignore
      }
      meetingRecRef.current = null;
    }
    setCoreMode(wakeEnabledRef.current ? "wake" : "idle");

    const fullText = meetingTranscript.trim();
    if (fullText.length < 10) {
      setMeetingError("Capture or paste at least a couple sentences first, Boss.");
      return;
    }

    setMeetingSummarizing(true);
    setMeetingError(null);

    try {
      const res = await fetch("/api/meeting-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: fullText,
          memories: selectRelevantMemories(fullText, memories, 15),
        }),
      });
      const data = (await res.json()) as MeetingSummaryResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to summarize meeting.");
      }

      setMeetingSummary(data);

      // Save meeting summary + extracted action items to Ultron Memory
      const toStore: Array<{
        category: MemoryItem["category"];
        content: string;
        source: "meeting";
      }> = [
        {
          category: "meetings",
          content: `${data.title}: ${data.summary}`,
          source: "meeting",
        },
        ...data.actionItems.slice(0, 4).map((item) => ({
          category: "tasks" as const,
          content: `[${data.title}] ${item}`,
          source: "meeting" as const,
        })),
        ...(data.memoryFacts ?? []).map((f) => ({
          category: f.category,
          content: f.content,
          source: "meeting" as const,
        })),
      ];

      const merged = addOrMergeMemories(memoriesRef.current, toStore);
      setMemories(merged.updated);
    } catch (err) {
      setMeetingError(err instanceof Error ? err.message : "Summarization error.");
    } finally {
      setMeetingSummarizing(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <HudNav
        geminiReady={health?.gemini}
        elevenLabsReady={health?.elevenlabs}
        googleConnected={googleStatus?.connected}
      />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-8 pt-4">
        {/* Tactical Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-zinc-950/75 px-3 py-2.5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runMorningBrief}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>Morning Brief</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMeetingOpen(true);
                setMeetingError(null);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-1.5 text-xs font-medium text-[#ff8b97] hover:bg-[#ff3046]/20 transition-colors cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5 text-[#ff3046]" />
              <span>Meeting Mode</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!wakeEnabled) {
                  const SpeechRec =
                    window.SpeechRecognition || window.webkitSpeechRecognition;
                  if (!SpeechRec) {
                    setStatusBanner(
                      "Wake word requires Web Speech API (Chrome / Edge / Android Chrome)."
                    );
                    return;
                  }
                }
                setWakeEnabled((prev) => !prev);
              }}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                wakeEnabled
                  ? "border-[#00e5ff]/70 bg-[#00e5ff]/15 text-[#00e5ff] shadow-[0_0_15px_rgba(0,229,255,0.2)]"
                  : "border-white/15 bg-white/5 text-zinc-400 hover:text-white"
              }`}
            >
              <Ear className="h-3.5 w-3.5" />
              <span>&ldquo;Hey Ultron&rdquo; {wakeEnabled ? "ON" : "OFF"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={speechLang}
              onChange={(e) =>
                setSpeechLang(e.target.value as "en-IN" | "en-US" | "hi-IN")
              }
              aria-label="Speech recognition language"
              className="rounded-lg border border-white/15 bg-black px-2 py-1 font-mono text-[11px] text-zinc-300 focus:border-[#00e5ff] focus:outline-none"
            >
              <option value="en-IN">EN + Hinglish (IN)</option>
              <option value="en-US">English (US)</option>
              <option value="hi-IN">Hindi / Hinglish</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (coreMode === "speaking") stopAudioPlayback();
                setVoiceEnabled((v) => !v);
              }}
              className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                voiceEnabled
                  ? "border-[#00e5ff]/40 bg-[#00e5ff]/10 text-[#00e5ff]"
                  : "border-white/15 bg-white/5 text-zinc-500"
              }`}
              title={voiceEnabled ? "Voice replies enabled" : "Voice replies muted"}
              aria-label="Toggle voice output"
            >
              {voiceEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Setup Warning if Keys Missing */}
        {health && (!health.gemini || !health.elevenlabs) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            <span>
              {!health.gemini && "GEMINI_API_KEY missing in .env.local. "}
              {!health.elevenlabs && "ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID missing in .env.local."}
            </span>
            <span className="font-mono text-[10px] text-amber-300">
              Server-only keys • Never exposed to browser
            </span>
          </div>
        )}

        {/* Center Ultron Core + Big Mic */}
        <section className="my-4 flex flex-col items-center justify-center">
          <UltronCore
            mode={coreMode}
            audioLevel={audioLevel}
            onClick={handleMicToggle}
          />

          {/* Live Speech Interim Readout */}
          {interimTranscript && (
            <div className="mt-3 max-w-md rounded-xl border border-[#00e5ff]/35 bg-[#00e5ff]/10 px-4 py-2 text-center text-sm text-[#c8f8ff]">
              &ldquo;{interimTranscript}&rdquo;
            </div>
          )}

          {statusBanner && (
            <div className="mt-3 max-w-lg rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-2 text-center text-xs text-[#ff9aa5]">
              {statusBanner}
            </div>
          )}

          {/* Big Mic Button */}
          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              onClick={handleMicToggle}
              aria-label={coreMode === "listening" ? "Stop listening" : "Talk to Ultron"}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all duration-200 cursor-pointer ${
                coreMode === "listening"
                  ? "border-white bg-[#ff3046] text-white scale-105 shadow-[0_0_45px_rgba(255,48,70,0.85)]"
                  : "border-[#ff3046]/80 bg-zinc-950 text-[#ff3046] hover:bg-[#ff3046]/15 hover:scale-105 shadow-[0_0_28px_rgba(255,48,70,0.35)]"
              }`}
            >
              {coreMode === "listening" ? (
                <MicOff className="h-8 w-8" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>
          <p className="mt-2 font-mono text-[11px] tracking-widest text-zinc-500">
            {coreMode === "listening"
              ? "TAP TO SEND"
              : "TAP MIC TO SPEAK (ENGLISH / HINGLISH)"}
          </p>

          {/* Compact Text Command Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputText);
            }}
            className="mt-4 flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-white/15 bg-zinc-950/90 p-1.5 focus-within:border-[#00e5ff]/60 transition-colors"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Command Ultron (e.g. 'Meeting kal 4 baje set karo' or 'Remember my goal...')..."
              className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || coreMode === "thinking"}
              className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold tracking-wider text-white hover:bg-[#ff475b] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">SEND</span>
            </button>
          </form>
        </section>

        {/* Chat History Below */}
        <section className="flex flex-1 flex-col rounded-2xl border border-white/10 bg-zinc-950/70 backdrop-blur-md overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#00e5ff]" />
              <span className="font-mono text-[11px] tracking-[0.2em] text-zinc-400">
                TRANSMISSION LOG
              </span>
              <Link
                href="/memory"
                className="ml-2 inline-flex items-center gap-1 rounded-full border border-[#00e5ff]/30 bg-[#00e5ff]/10 px-2 py-0.5 font-mono text-[10px] text-[#00e5ff] hover:bg-[#00e5ff]/20"
              >
                <Brain className="h-3 w-3" />
                <span>{memories.length} memories</span>
              </Link>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  saveChatHistory([]);
                }}
                className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-[#ff3046] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="max-h-[360px] flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-zinc-400">
                  All systems nominal, Boss. Tap the mic or say{" "}
                  <span className="text-[#00e5ff]">&ldquo;Hey Ultron&rdquo;</span> when
                  Wake Radar is armed.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {[
                    "Hey Ultron, aaj ka schedule kya hai?",
                    "Mera naam yaad rakho",
                    "Meeting kal 4 baje set karo",
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void sendMessage(sample)}
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300 hover:border-[#00e5ff]/40 hover:text-white cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl border px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "border-[#00e5ff]/35 bg-[#00e5ff]/10 text-zinc-100"
                        : "border-[#ff3046]/35 bg-[#ff3046]/10 text-zinc-100"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-4 font-mono text-[10px] tracking-widest">
                      <span
                        className={
                          msg.role === "user" ? "text-[#00e5ff]" : "text-[#ff3046]"
                        }
                      >
                        {msg.role === "user" ? "BOSS" : "ULTRON"}
                      </span>
                      <div className="flex items-center gap-2">
                        {msg.role === "assistant" && (
                          <button
                            type="button"
                            onClick={() => void speakWithUltron(msg.content)}
                            className="text-zinc-400 hover:text-white cursor-pointer"
                            title="Replay voice"
                            aria-label="Replay voice"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {/* Auto-saved memories indicator */}
                    {msg.memoriesSaved && msg.memoriesSaved.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                        {msg.memoriesSaved.map((fact, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-full border border-[#00e5ff]/30 bg-black/50 px-2 py-0.5 text-[10px] text-[#00e5ff]"
                          >
                            <Brain className="h-2.5 w-2.5" />
                            <span>Saved: {fact}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Created Calendar Event */}
                    {msg.calendarCreated && (
                      <div className="mt-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Scheduled: {msg.calendarCreated.summary}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-emerald-300/80">
                          {new Date(msg.calendarCreated.start).toLocaleString()}
                        </div>
                      </div>
                    )}

                    {/* Pending Calendar Event needing permission or confirmation */}
                    {msg.pendingCalendarIntent && (
                      <div className="mt-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5 text-xs text-amber-100">
                        <div className="font-semibold">
                          Event Ready: {msg.pendingCalendarIntent.summary}
                        </div>
                        <div className="font-mono text-[10px] text-amber-200/80">
                          {new Date(
                            msg.pendingCalendarIntent.startIso
                          ).toLocaleString()}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {!googleStatus?.connected ? (
                            <Link
                              href="/api/auth/google?scopeMode=calendar_write&returnTo=/"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00e5ff] px-2.5 py-1 text-[11px] font-semibold text-black"
                            >
                              <CalendarPlus className="h-3 w-3" />
                              <span>Connect Google &amp; Authorize Calendar</span>
                            </Link>
                          ) : msg.needsCalendarWriteScope &&
                            !googleStatus?.hasCalendarWrite ? (
                            <Link
                              href="/api/auth/google?scopeMode=calendar_write&returnTo=/"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00e5ff] px-2.5 py-1 text-[11px] font-semibold text-black"
                            >
                              <CalendarPlus className="h-3 w-3" />
                              <span>Authorize Calendar Write</span>
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void confirmPendingCalendar(
                                  msg.id,
                                  msg.pendingCalendarIntent!
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff3046] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <CalendarPlus className="h-3 w-3" />
                              <span>Confirm &amp; Schedule</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={chatBottomRef} />
          </div>
        </section>
      </main>

      <MorningBriefModal
        open={briefOpen}
        loading={briefLoading}
        error={briefError}
        brief={briefData}
        watchlist={watchlist}
        isSpeaking={coreMode === "speaking"}
        onUpdateWatchlist={(next) => {
          setWatchlist(next);
          saveWatchlist(next);
        }}
        onRefresh={runMorningBrief}
        onSpeak={(t) => void speakWithUltron(t)}
        onStopSpeak={stopAudioPlayback}
        onClose={() => setBriefOpen(false)}
      />

      <MeetingModePanel
        open={meetingOpen}
        isRecording={meetingRecording}
        transcript={meetingTranscript}
        interimText={meetingInterim}
        summarizing={meetingSummarizing}
        summary={meetingSummary}
        error={meetingError}
        onTranscriptChange={setMeetingTranscript}
        onStartRecording={startMeetingRecording}
        onStopAndSummarize={() => void stopAndSummarizeMeeting()}
        onClose={() => {
          if (meetingRecording) {
            setMeetingRecording(false);
            if (meetingRecRef.current) {
              meetingRecRef.current.onend = null;
              try {
                meetingRecRef.current.stop();
              } catch {
                // ignore
              }
            }
            setCoreMode(wakeEnabledRef.current ? "wake" : "idle");
          }
          setMeetingOpen(false);
        }}
      />
    </div>
  );
}

