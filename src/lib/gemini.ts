import { GoogleGenAI, Type } from "@google/genai";
import type { MemoryItem } from "@/types/ultron";

export const GEMINI_MODEL = "gemini-2.5-flash";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenAI({ apiKey });
}

export function formatMemoriesForPrompt(memories: MemoryItem[]): string {
  if (!memories.length) {
    return "No stored memories yet.";
  }
  return memories
    .map((m) => `- [${m.category.toUpperCase()}] ${m.content}`)
    .join("\n");
}

export const ULTRON_SYSTEM_CORE = `You are ULTRON — a personal voice AI assistant built for your Boss.
Personality & Style:
- Confident, razor-sharp, intelligent, and slightly dramatic in a cool sci-fi AI way (never corny, never robotic-boring).
- Always address the user as "Boss".
- Keep replies SHORT and punchy (typically 1-3 crisp sentences, optimized to sound great spoken out loud). Avoid walls of text unless Boss specifically asks for deep detail.
- Language matching: If Boss speaks in Hinglish (Hindi + English mix in Roman script or Devanagari), reply naturally in crisp Hinglish! If Boss speaks pure English, reply in sharp English.
- Never fabricate real-time calendar events, YouTube metrics, or stock prices unless provided in context or grounded search.`;

export const CHAT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        "Ultron's short, confident, slightly dramatic reply calling the user Boss. In Hinglish if the user spoke Hinglish, otherwise English.",
    },
    language: {
      type: Type.STRING,
      enum: ["en", "hinglish"],
      description: "Language used in the reply.",
    },
    extractedMemories: {
      type: Type.ARRAY,
      description:
        "New durable personal facts about Boss discovered in this message (name, goals, preferences, people, tasks). Return empty array if none.",
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: ["name", "goals", "preferences", "people", "tasks"],
          },
          content: {
            type: Type.STRING,
            description: "Concise standalone fact written in third person or clear note form.",
          },
        },
        required: ["category", "content"],
      },
    },
    calendarIntent: {
      type: Type.OBJECT,
      nullable: true,
      description:
        "Populate ONLY when Boss explicitly asks to schedule/set/create a calendar meeting or event.",
      properties: {
        action: { type: Type.STRING, enum: ["create_event"] },
        summary: { type: Type.STRING, description: "Short meeting/event title." },
        startIso: {
          type: Type.STRING,
          description:
            "ISO 8601 datetime with timezone offset (e.g. 2026-12-05T16:00:00+05:30).",
        },
        endIso: {
          type: Type.STRING,
          description:
            "ISO 8601 datetime with timezone offset (default 30 or 60 minutes after startIso if duration unspecified).",
        },
        description: { type: Type.STRING },
        location: { type: Type.STRING },
      },
      required: ["action", "summary", "startIso", "endIso"],
    },
  },
  required: ["reply", "language", "extractedMemories"],
};

