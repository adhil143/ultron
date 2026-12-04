"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Brain,
  Check,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { HudNav } from "@/components/HudNav";
import {
  addOrMergeMemories,
  loadMemories,
  loadWatchlist,
  MEMORY_CATEGORIES,
  saveMemories,
  saveWatchlist,
} from "@/lib/memory-client";
import type {
  GoogleAuthStatus,
  HealthStatus,
  MemoryCategory,
  MemoryItem,
} from "@/types/ultron";

export default function MemoryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [filterCat, setFilterCat] = useState<MemoryCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("goals");
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingCategory, setEditingCategory] = useState<MemoryCategory>("goals");
  const [tickerInput, setTickerInput] = useState("");
  const [health, setHealth] = useState<HealthStatus | undefined>(undefined);
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      setMemories(loadMemories());
      setWatchlist(loadWatchlist());
    });
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: HealthStatus) => setHealth(d))
      .catch(() => {});
    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d: GoogleAuthStatus) => setGoogleStatus(d))
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return memories.filter((m) => {
      if (filterCat !== "all" && m.category !== filterCat) return false;
      if (
        search.trim() &&
        !m.content.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [memories, filterCat, search]);

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    const { updated } = addOrMergeMemories(memories, [
      { category: newCategory, content: newContent.trim(), source: "manual" },
    ]);
    setMemories(updated);
    setNewContent("");
  };

  const handleDelete = (id: string) => {
    const next = memories.filter((m) => m.id !== id);
    setMemories(next);
    saveMemories(next);
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditingText(item.content);
    setEditingCategory(item.category);
  };

  const saveEdit = () => {
    if (!editingId || !editingText.trim()) return;
    const next = memories.map((m) =>
      m.id === editingId
        ? {
            ...m,
            content: editingText.trim(),
            category: editingCategory,
            updatedAt: new Date().toISOString(),
          }
        : m
    );
    setMemories(next);
    saveMemories(next);
    setEditingId(null);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ memories, watchlist }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ultron-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tickerInput.trim().toUpperCase();
    if (!cleaned) return;
    if (!watchlist.includes(cleaned)) {
      const next = [...watchlist, cleaned];
      setWatchlist(next);
      saveWatchlist(next);
    }
    setTickerInput("");
  };

  return (
    <div className="flex min-h-screen flex-col">
      <HudNav
        geminiReady={health?.gemini}
        elevenLabsReady={health?.elevenlabs}
        googleConnected={googleStatus?.connected}
      />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] tracking-[0.25em] text-[#00e5ff]">
              NEURAL ENGRAM ARCHIVE
            </p>
            <h1
              className="text-2xl font-bold tracking-wider text-white"
              style={{ fontFamily: "var(--font-orbitron)" }}
            >
              ULTRON MEMORY
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Facts saved automatically from chats &amp; meetings. Relevant memories are injected into every Ultron request.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 hover:border-[#00e5ff]/50 hover:text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            {memories.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMemories([]);
                  saveMemories([]);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-2 text-xs text-[#ff8b97] hover:bg-[#ff3046]/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Add Memory Card */}
        <form
          onSubmit={handleAddMemory}
          className="rounded-2xl border border-white/10 bg-zinc-950/80 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-[#00e5ff]">
            <Brain className="h-4 w-4" />
            <span>STORE NEW FACT</span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-zinc-200 focus:border-[#00e5ff] focus:outline-none"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g. Boss prefers concise Hinglish replies and morning standups at 9 AM"
              className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00e5ff] focus:outline-none"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold tracking-wider text-white hover:bg-[#ff4559] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>ADD</span>
            </button>
          </div>
        </form>

        {/* Watchlist Manager */}
        <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-emerald-400">
              <TrendingUp className="h-4 w-4" />
              <span>MORNING BRIEF STOCK WATCHLIST</span>
            </div>
            <form onSubmit={handleAddTicker} className="flex items-center gap-2">
              <input
                type="text"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value)}
                placeholder="Ticker (e.g. TATAMOTORS.NS)"
                className="w-44 rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-white placeholder-zinc-600 focus:border-[#00e5ff] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl border border-[#00e5ff]/40 bg-[#00e5ff]/10 px-3 py-1.5 text-xs text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2">
            {watchlist.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 font-mono text-xs text-zinc-200"
              >
                <span>{t}</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = watchlist.filter((x) => x !== t);
                    setWatchlist(next);
                    saveWatchlist(next);
                  }}
                  className="text-zinc-500 hover:text-[#ff3046] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Filter + Search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat("all")}
              className={`rounded-full border px-3 py-1 text-xs cursor-pointer ${
                filterCat === "all"
                  ? "border-[#ff3046]/60 bg-[#ff3046]/20 text-white"
                  : "border-white/10 bg-zinc-950 text-zinc-400"
              }`}
            >
              All ({memories.length})
            </button>
            {MEMORY_CATEGORIES.map((c) => {
              const count = memories.filter((m) => m.category === c.value).length;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setFilterCat(c.value)}
                  className={`rounded-full border px-3 py-1 text-xs cursor-pointer ${
                    filterCat === c.value
                      ? "border-[#00e5ff]/60 bg-[#00e5ff]/15 text-white"
                      : "border-white/10 bg-zinc-950 text-zinc-400"
                  }`}
                >
                  {c.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memories..."
              className="w-full sm:w-56 rounded-xl border border-white/15 bg-zinc-950 pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-600 focus:border-[#00e5ff] focus:outline-none"
            />
          </div>
        </div>

        {/* Memory List */}
        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-zinc-950/60 py-12 text-center text-sm text-zinc-500">
              No memories matching this view yet. Talk to Ultron or add facts above, Boss.
            </div>
          ) : (
            filtered.map((item) => {
              const meta =
                MEMORY_CATEGORIES.find((c) => c.value === item.category) ??
                MEMORY_CATEGORIES[0];
              const isEditing = editingId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-zinc-950/85 p-4 transition-colors hover:border-white/20"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={editingCategory}
                          onChange={(e) =>
                            setEditingCategory(e.target.value as MemoryCategory)
                          }
                          className="rounded-lg border border-white/15 bg-black px-2.5 py-1 text-xs text-white"
                        >
                          {MEMORY_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 rounded-lg border border-[#00e5ff]/50 bg-black px-3 py-1.5 text-sm text-white focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-white/15 px-3 py-1 text-xs text-zinc-400 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="flex items-center gap-1 rounded-lg bg-[#00e5ff] px-3 py-1 text-xs font-semibold text-black cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${meta.accent}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-zinc-500">
                            {item.source} •{" "}
                            {new Date(item.updatedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-100">{item.content}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                          aria-label="Edit memory"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#ff3046]/15 hover:text-[#ff3046] cursor-pointer"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}

