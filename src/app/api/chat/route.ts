import { NextRequest, NextResponse } from "next/server";
import {
  CHAT_RESPONSE_SCHEMA,
  formatMemoriesForPrompt,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
} from "@/lib/gemini";
import { ULTRON_SYSTEM_CORE } from "@/lib/gemini";
import { createCalendarEvent, fetchTodayCalendarEvents } from "@/lib/google-apis";
import {
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
  hasScope,
  SCOPE_CALENDAR_READ,
  SCOPE_CALENDAR_WRITE,
} from "@/lib/google-oauth";
import type { CalendarIntent, MemoryCategory, MemoryItem } from "@/types/ultron";

interface ChatRequestBody {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  memories?: MemoryItem[];
  timezone?: string;
  nowIso?: string;
}

interface GeminiChatPayload {
  reply: string;
  language: "en" | "hinglish";
  extractedMemories: Array<{
    category: MemoryCategory;
    content: string;
  }>;
  calendarIntent?: CalendarIntent | null;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const message = body.message?.trim();

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is missing. Add it to .env.local (and Vercel env vars) to activate Ultron's brain.",
        },
        { status: 503 }
      );
    }

    const timeZone = body.timezone || "Asia/Kolkata";
    const nowIso = body.nowIso || new Date().toISOString();

    const { session, refreshedCookieValue } = await getGoogleSession();
    const canReadCal = Boolean(
      session &&
        (hasScope(session.scopes, SCOPE_CALENDAR_READ) ||
          hasScope(session.scopes, SCOPE_CALENDAR_WRITE))
    );
    const canWriteCal = Boolean(
      session && hasScope(session.scopes, SCOPE_CALENDAR_WRITE)
    );

    // Give Gemini today's calendar context if user asks about schedule/meetings and Google is connected
    let calendarContext = "Google Calendar: Not connected.";
    if (canReadCal && session) {
      try {
        const events = await fetchTodayCalendarEvents(session.accessToken, timeZone);
        calendarContext =
          events.length > 0
            ? `Today's Google Calendar events:\n${events
                .map((e) => `- ${e.summary} (${e.start} to ${e.end})`)
                .join("\n")}`
            : "Today's Google Calendar: No events scheduled for today.";
      } catch {
        calendarContext = "Google Calendar: Connected, could not fetch today's events.";
      }
    }

    const recentHistory = (body.history ?? [])
      .slice(-8)
      .map((h) => `${h.role === "user" ? "Boss" : "ULTRON"}: ${h.content}`)
      .join("\n");

    const prompt = `Current local time: ${nowIso}
User timezone: ${timeZone}
Google Calendar write permission active: ${canWriteCal ? "YES" : "NO"}

${calendarContext}

Known memories about Boss:
${formatMemoriesForPrompt(body.memories ?? [])}

Recent conversation:
${recentHistory || "(none)"}

Latest message from Boss:
${message}

Instructions:
1. Reply as ULTRON to Boss. Keep it crisp (1-3 sentences), confident, slightly dramatic, and match Hinglish if Boss used Hinglish.
2. Extract any NEW personal facts about Boss (name, goals, preferences, people, tasks) into extractedMemories. Do not repeat facts already in Known memories.
3. If Boss asks to schedule/create a meeting or reminder (e.g. "meeting kal 4 baje set karo", "schedule call tomorrow 10am"), populate calendarIntent with accurate ISO datetimes in ${timeZone} relative to ${nowIso}. Default duration is 30 minutes if unspecified.`;

    const ai = getGeminiClient();
    const result = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: ULTRON_SYSTEM_CORE,
        responseMimeType: "application/json",
        responseSchema: CHAT_RESPONSE_SCHEMA,
        temperature: 0.7,
      },
    });

    const rawText = result.text ?? "";
    let parsed: GeminiChatPayload;
    try {
      parsed = JSON.parse(rawText) as GeminiChatPayload;
    } catch {
      parsed = {
        reply: rawText || "Systems online, Boss. Repeat that transmission.",
        language: "en",
        extractedMemories: [],
        calendarIntent: null,
      };
    }

    let calendarCreated = undefined;
    let pendingCalendarIntent: CalendarIntent | undefined = undefined;
    let needsCalendarWriteScope = false;

    if (parsed.calendarIntent && parsed.calendarIntent.action === "create_event") {
      if (session && canWriteCal) {
        try {
          calendarCreated = await createCalendarEvent(
            session.accessToken,
            parsed.calendarIntent,
            timeZone
          );
        } catch {
          pendingCalendarIntent = parsed.calendarIntent;
        }
      } else {
        pendingCalendarIntent = parsed.calendarIntent;
        needsCalendarWriteScope = true;
        if (!session) {
          parsed.reply = `${parsed.reply} Connect Google on the Google tab to lock this onto your calendar, Boss.`;
        } else {
          parsed.reply = `${parsed.reply} Tap "Authorize Calendar Write" below so I can lock this onto your Google Calendar, Boss.`;
        }
      }
    }

    const response = NextResponse.json({
      reply: parsed.reply,
      language: parsed.language ?? "en",
      extractedMemories: parsed.extractedMemories ?? [],
      calendarCreated,
      pendingCalendarIntent,
      needsCalendarWriteScope,
    });

    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate reply.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

