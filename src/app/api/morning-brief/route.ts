import { NextRequest, NextResponse } from "next/server";
import {
  formatMemoriesForPrompt,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  ULTRON_SYSTEM_CORE,
} from "@/lib/gemini";
import { fetchTodayCalendarEvents, fetchYouTubeOverview } from "@/lib/google-apis";
import {
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
  hasScope,
  SCOPE_CALENDAR_READ,
  SCOPE_CALENDAR_WRITE,
  SCOPE_YOUTUBE_READ,
  SCOPE_YOUTUBE_WRITE,
} from "@/lib/google-oauth";
import type {
  CalendarEventItem,
  GroundingSource,
  MemoryItem,
  MorningBriefResult,
  YouTubeChannelStats,
} from "@/types/ultron";

const DISCLAIMER = "General info, not investment advice" as const;

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      watchlist?: string[];
      memories?: MemoryItem[];
      timezone?: string;
    };

    const watchlist =
      body.watchlist && body.watchlist.length > 0
        ? body.watchlist
        : ["RELIANCE.NS", "TCS.NS", "NVDA", "AAPL"];
    const timeZone = body.timezone || "Asia/Kolkata";

    const { session, refreshedCookieValue } = await getGoogleSession();

    let calendarEvents: CalendarEventItem[] = [];
    let calendarSummary = "Google Calendar not connected.";
    let youtubeStats: YouTubeChannelStats | null = null;
    let youtubeSummary = "YouTube account not connected.";

    if (session) {
      const canCal =
        hasScope(session.scopes, SCOPE_CALENDAR_READ) ||
        hasScope(session.scopes, SCOPE_CALENDAR_WRITE);
      const canYt =
        hasScope(session.scopes, SCOPE_YOUTUBE_READ) ||
        hasScope(session.scopes, SCOPE_YOUTUBE_WRITE);

      if (canCal) {
        try {
          calendarEvents = await fetchTodayCalendarEvents(
            session.accessToken,
            timeZone
          );
          calendarSummary =
            calendarEvents.length > 0
              ? `${calendarEvents.length} event(s) scheduled today.`
              : "Clear schedule today — zero meetings.";
        } catch {
          calendarSummary = "Unable to read today's Calendar events.";
        }
      }

      if (canYt) {
        try {
          const yt = await fetchYouTubeOverview(session.accessToken);
          youtubeStats = yt.channel;
          if (yt.channel) {
            const latest = yt.videos[0];
            youtubeSummary = `${yt.channel.title}: ${Number(
              yt.channel.subscriberCount
            ).toLocaleString()} subs, ${Number(
              yt.channel.viewCount
            ).toLocaleString()} total views.${
              latest
                ? ` Latest video "${latest.title}" has ${Number(
                    latest.viewCount
                  ).toLocaleString()} views.`
                : ""
            }`;
          } else {
            youtubeSummary = "No YouTube channel found on this Google account.";
          }
        } catch {
          youtubeSummary = "Unable to fetch YouTube stats.";
        }
      }
    }

    const nowStr = new Date().toLocaleString("en-IN", { timeZone });

    const marketPrompt = `Current date/time (${timeZone}): ${nowStr}
Boss's Stock Watchlist: ${watchlist.join(", ")}
Today's Calendar: ${calendarSummary}
${calendarEvents.map((e) => `- ${e.summary} (${e.start})`).join("\n")}
YouTube Stats: ${youtubeSummary}
Boss's Memories:
${formatMemoriesForPrompt(body.memories ?? [])}

Use Google Search to gather the latest pre-market / market news, key price moves, and catalysts for each stock in Boss's watchlist (${watchlist.join(
      ", "
    )}).

Return a sharp, structured briefing in markdown with exactly these 3 sections:
### GREETING & SPOKEN BRIEF
(2-4 punchy sentences as ULTRON addressing Boss that combine today's calendar, YouTube numbers, and top market headline — ready to read out loud.)

### MARKET & WATCHLIST BRIEF
(Bullet point per ticker in the watchlist with latest news/catalyst/sentiment. Keep it crisp.)

### NOTICE
End with the exact line: ${DISCLAIMER}`;

    const ai = getGeminiClient();
    const result = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: marketPrompt,
      config: {
        systemInstruction: ULTRON_SYSTEM_CORE,
        tools: [{ googleSearch: {} }],
        temperature: 0.4,
      },
    });

    const fullText = result.text ?? "";

    // Extract spoken script from first section if present
    const spokenMatch = fullText.match(
      /###\s*GREETING & SPOKEN BRIEF\s*([\s\S]*?)(?=###\s*MARKET|$)/i
    );
    const marketMatch = fullText.match(
      /###\s*MARKET & WATCHLIST BRIEF\s*([\s\S]*?)(?=###\s*NOTICE|$)/i
    );

    const spokenScript =
      spokenMatch?.[1]?.trim() ||
      `Good morning, Boss. ${calendarSummary} ${youtubeSummary} Your market brief is ready. ${DISCLAIMER}.`;

    const marketBrief = marketMatch?.[1]?.trim() || fullText;

    // Extract Google Search grounding sources
    const groundingMeta = result.candidates?.[0]?.groundingMetadata;
    const sources: GroundingSource[] = [];
    const seen = new Set<string>();
    for (const chunk of groundingMeta?.groundingChunks ?? []) {
      const uri = chunk.web?.uri;
      const title = chunk.web?.title || uri;
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        sources.push({ title: title || uri, uri });
      }
    }

    const brief: MorningBriefResult = {
      generatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER,
      greeting: `Morning Brief — ${new Date().toLocaleDateString("en-IN", {
        timeZone,
        weekday: "short",
        day: "numeric",
        month: "short",
      })}`,
      spokenScript,
      calendarSummary,
      calendarEvents,
      youtubeSummary,
      youtubeStats,
      marketBrief,
      watchlist,
      sources,
    };

    const response = NextResponse.json(brief);
    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return response;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to generate morning brief.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

