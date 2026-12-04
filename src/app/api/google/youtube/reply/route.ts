import { NextRequest, NextResponse } from "next/server";
import { postYouTubeCommentReply } from "@/lib/google-apis";
import {
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
  hasScope,
  SCOPE_YOUTUBE_WRITE,
} from "@/lib/google-oauth";

export async function POST(request: NextRequest) {
  const { session, refreshedCookieValue } = await getGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Google account not connected." }, { status: 401 });
  }

  if (!hasScope(session.scopes, SCOPE_YOUTUBE_WRITE)) {
    return NextResponse.json(
      {
        error:
          "YouTube comment posting permission is required. Click Authorize Reply Access first.",
        needsScopeUpgrade: "youtube_write",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      parentId?: string;
      text?: string;
      approved?: boolean;
    };

    if (!body.approved) {
      return NextResponse.json(
        { error: "Explicit Boss approval is required before posting." },
        { status: 400 }
      );
    }

    if (!body.parentId || !body.text?.trim()) {
      return NextResponse.json(
        { error: "Missing comment parentId or reply text." },
        { status: 400 }
      );
    }

    const posted = await postYouTubeCommentReply(
      session.accessToken,
      body.parentId,
      body.text.trim()
    );

    const response = NextResponse.json({ posted });
    if (refreshedCookieValue) {
      response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
    }
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to post YouTube reply.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

