import { NextResponse } from "next/server";
import { fetchYouTubeOverview } from "@/lib/google-apis";
import {
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
  hasScope,
  SCOPE_YOUTUBE_READ,
  SCOPE_YOUTUBE_WRITE,
} from "@/lib/google-oauth";

export async function GET() {
  const { session, refreshedCookieValue } = await getGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Google account not connected." }, { status: 401 });
  }

  const canRead =
    hasScope(session.scopes, SCOPE_YOUTUBE_READ) ||
    hasScope(session.scopes, SCOPE_YOUTUBE_WRITE);

  if (!canRead) {
    return NextResponse.json(
      { error: "YouTube read scope not granted." },
      { status: 403 }
    );
  }

  try {
    const data = await fetchYouTubeOverview(session.accessToken);
    const response = NextResponse.json(data);
    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch YouTube data.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

