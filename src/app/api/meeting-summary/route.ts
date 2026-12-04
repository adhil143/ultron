import { Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  formatMemoriesForPrompt,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  ULTRON_SYSTEM_CORE,
} from "@/lib/gemini";
import type { MemoryItem } from "@/types/ultron";

const MEETING_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Short descriptive meeting title." },
    summary: {
      type: Type.STRING,
      description: "Clean executive summary of the meeting in 2-4 sentences.",
    },
    decisions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Key decisions reached.",
    },
    actionItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Concrete action items with owner or deadline if mentioned.",
    },
    memoryFacts: {
      type: Type.ARRAY,
      description:
        "1-4 durable memory entries to save (e.g. meeting summary + key tasks/people).",
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: ["meetings", "tasks", "people", "goals", "preferences"],
          },
          content: { type: Type.STRING },
        },
        required: ["category", "content"],
      },
    },
  },
  required: ["title", "summary", "decisions", "actionItems", "memoryFacts"],
};

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      transcript?: string;
      memories?: MemoryItem[];
    };
    const transcript = body.transcript?.trim();
    if (!transcript || transcript.length < 10) {
      return NextResponse.json(
        { error: "Meeting transcript is too short to summarize." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Known context about Boss:
${formatMemoriesForPrompt(body.memories ?? [])}

Raw Meeting Transcript (English / Hinglish):
${transcript}

Produce a clean structured meeting summary, decisions, action items, and concise memoryFacts to store in Boss's long-term memory.`,
      config: {
        systemInstruction: ULTRON_SYSTEM_CORE,
        responseMimeType: "application/json",
        responseSchema: MEETING_SCHEMA,
        temperature: 0.35,
      },
    });

    const parsed = JSON.parse(res.text ?? "{}");
    return NextResponse.json(parsed);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to summarize meeting.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

