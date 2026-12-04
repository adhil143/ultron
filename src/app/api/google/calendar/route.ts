import { NextRequest, NextResponse } from "next/server";
import { createCalendarEvent, fetchTodayCalendarEvents } from "@/lib/google-apis";
import {
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
  hasScope,
  SCOPE_CALENDAR_READ,
  SCOPE_CALENDAR_WRITE,
} from "@/lib/google-oauth";
import type { CalendarIntent } from "@/types/ultron";

export async function GET(request: NextRequest) {
  const { session, refreshedCookieValue } = await getGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Google account not connected." }, { status: 401 });
  }

  const canRead =
    hasScope(session.scopes, SCOPE_CALENDAR_READ) ||
    hasScope(session.scopes, SCOPE_CALENDAR_WRITE);

  if (!canRead) {
    return NextResponse.json(
      { error: "Calendar read scope not granted." },
      { status: 403 }
    );
  }

  try {
    const timeZone = request.nextUrl.searchParams.get("tz") || "Asia/Kolkata";
    const events = await fetchTodayCalendarEvents(session.accessToken, timeZone);

    const response = NextResponse.json({ events });
    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load calendar.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, refreshedCookieValue } = await getGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Google account not connected." }, { status: 401 });
  }

  if (!hasScope(session.scopes, SCOPE_CALENDAR_WRITE)) {
    return NextResponse.json(
      {
        error: "Calendar write permission is required to create events.",
        needsScopeUpgrade: "calendar_write",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      intent?: CalendarIntent;
      timezone?: string;
    };

    if (!body.intent?.summary || !body.intent?.startIso || !body.intent?.endIso) {
      return NextResponse.json(
        { error: "Missing summary, startIso, or endIso." },
        { status: 400 }
      );
    }

    const event = await createCalendarEvent(
      session.accessToken,
      body.intent,
      body.timezone || "Asia/Kolkata"
    );

    const response = NextResponse.json({ event });
    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create event.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

