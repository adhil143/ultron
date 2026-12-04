import { NextRequest, NextResponse } from "next/server";
import { encryptJson } from "@/lib/auth-crypto";
import {
  cookieOptions,
  getAppOrigin,
  getGoogleSession,
  getRedirectUri,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SESSION_COOKIE,
  type GoogleSession,
} from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  const origin = getAppOrigin(request);
  const code = request.nextUrl.searchParams.get("code");
  const stateParam = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(`${origin}/google?error=${encodeURIComponent(oauthError)}`);
  }

  if (!code || !stateParam) {
    return NextResponse.redirect(`${origin}/google?error=missing_oauth_code`);
  }

  let parsedState: { nonce?: string; returnTo?: string } = {};
  try {
    parsedState = JSON.parse(
      Buffer.from(stateParam, "base64url").toString("utf8")
    ) as { nonce?: string; returnTo?: string };
  } catch {
    return NextResponse.redirect(`${origin}/google?error=invalid_oauth_state`);
  }

  const expectedNonce = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  if (!expectedNonce || parsedState.nonce !== expectedNonce) {
    return NextResponse.redirect(`${origin}/google?error=state_mismatch`);
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: getRedirectUri(request),
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${origin}/google?error=token_exchange_failed`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  // Fetch user profile
  let profile: { email?: string; name?: string; picture?: string } = {};
  try {
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (userRes.ok) {
      profile = (await userRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
    }
  } catch {
    // Non-fatal
  }

  const { session: existingSession } = await getGoogleSession();

  const newSession: GoogleSession = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || existingSession?.refreshToken,
    expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    scopes: tokenData.scope
      ? tokenData.scope.split(" ")
      : existingSession?.scopes ?? [],
    email: profile.email || existingSession?.email,
    name: profile.name || existingSession?.name,
    picture: profile.picture || existingSession?.picture,
  };

  const returnTo =
    parsedState.returnTo && parsedState.returnTo.startsWith("/")
      ? parsedState.returnTo
      : "/google";

  const response = NextResponse.redirect(`${origin}${returnTo}?connected=1`);
  response.cookies.set(
    GOOGLE_SESSION_COOKIE,
    encryptJson(newSession),
    cookieOptions()
  );
  response.cookies.delete(GOOGLE_OAUTH_STATE_COOKIE);
  return response;
}

