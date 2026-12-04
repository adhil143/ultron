"use client";

import type { ChatMessage, MemoryCategory, MemoryItem } from "@/types/ultron";

const MEMORY_KEY = "ultron.memories.v1";
const WATCHLIST_KEY = "ultron.watchlist.v1";
const CHAT_KEY = "ultron.chat.v1";

export const DEFAULT_WATCHLIST = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "NVDA", "AAPL"];

export const MEMORY_CATEGORIES: Array<{
  value: MemoryCategory;
  label: string;
  accent: string;
}> = [
  { value: "name", label: "Identity / Name", accent: "text-[#00e5ff] border-[#00e5ff]/40 bg-[#00e5ff]/10" },
  { value: "goals", label: "Goals", accent: "text-[#ff3046] border-[#ff3046]/40 bg-[#ff3046]/10" },
  { value: "preferences", label: "Preferences", accent: "text-amber-300 border-amber-400/40 bg-amber-400/10" },
  { value: "people", label: "People", accent: "text-emerald-300 border-emerald-400/40 bg-emerald-400/10" },
  { value: "tasks", label: "Tasks", accent: "text-fuchsia-300 border-fuchsia-400/40 bg-fuchsia-400/10" },
  { value: "meetings", label: "Meetings", accent: "text-sky-300 border-sky-400/40 bg-sky-400/10" },
];

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMemories(): MemoryItem[] {
  return safeReadJson<MemoryItem[]>(MEMORY_KEY, []);
}

export function saveMemories(memories: MemoryItem[]): void {
  safeWriteJson(MEMORY_KEY, memories);
}

export function addOrMergeMemories(
  existing: MemoryItem[],
  incoming: Array<{ category: MemoryCategory; content: string; source?: "auto" | "manual" | "meeting" }>
): { updated: MemoryItem[]; addedLabels: string[] } {
  const now = new Date().toISOString();
  const next = [...existing];
  const addedLabels: string[] = [];

  for (const item of incoming) {
    const normalized = item.content.trim();
    if (!normalized || normalized.length < 3) continue;

    // Deduplicate against existing entries (case-insensitive substring or exact match)
    const duplicate = next.find((m) => {
      const a = m.content.toLowerCase();
      const b = normalized.toLowerCase();
      return a === b || (a.includes(b) && Math.abs(a.length - b.length) < 12);
    });

    if (duplicate) {
      duplicate.updatedAt = now;
      continue;
    }

    const keywords = normalized
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 10);

    next.unshift({
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      category: item.category,
      content: normalized,
      keywords,
      source: item.source ?? "auto",
      createdAt: now,
      updatedAt: now,
    });
    addedLabels.push(normalized);
  }

  saveMemories(next);
  return { updated: next, addedLabels };
}

/**
 * Selects the most relevant memories for a query so every request carries
 * identity + keyword matches + recent high-priority context.
 */
export function selectRelevantMemories(
  query: string,
  memories: MemoryItem[],
  limit = 18
): MemoryItem[] {
  if (memories.length <= limit) return memories;

  const queryTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const scored = memories.map((m, idx) => {
    let score = 0;
    if (m.category === "name") score += 100;
    if (m.category === "preferences" || m.category === "goals") score += 15;
    if (m.category === "tasks") score += 10;

    const hay = `${m.category} ${m.content} ${(m.keywords ?? []).join(" ")}`.toLowerCase();
    for (const term of queryTerms) {
      if (hay.includes(term)) score += 25;
    }

    // Recency bonus
    score += Math.max(0, 20 - idx);
    return { m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.m);
}

export function loadWatchlist(): string[] {
  const list = safeReadJson<string[]>(WATCHLIST_KEY, DEFAULT_WATCHLIST);
  return list.length > 0 ? list : DEFAULT_WATCHLIST;
}

export function saveWatchlist(watchlist: string[]): void {
  safeWriteJson(WATCHLIST_KEY, watchlist);
}

export function loadChatHistory(): ChatMessage[] {
  return safeReadJson<ChatMessage[]>(CHAT_KEY, []);
}

export function saveChatHistory(messages: ChatMessage[]): void {
  safeWriteJson(CHAT_KEY, messages.slice(-60));
}

