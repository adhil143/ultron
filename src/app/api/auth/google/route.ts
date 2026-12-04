import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  cookieOptions,
  getRedirectUri,
  getScopesForMode,
  GOOGLE_OAUTH_STATE_COOKIE,
  isGoogleOAuthConfigured,
  type ScopeMode,
} from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/google?error=google_oauth_not_configured", request.url)
    );
  }

  const modeParam = request.nextUrl.searchParams.get("scopeMode");
  const scopeMode: ScopeMode =
    modeParam === "calendar_write" || modeParam === "youtube_write"
      ? modeParam
      : "readonly";

  const returnTo = request.nextUrl.searchParams.get("returnTo") || "/google";
  const safeReturnTo = returnTo.startsWith("/") ? returnTo : "/google";

  const nonce = crypto.randomBytes(16).toString("hex");
  const statePayload = JSON.stringify({ nonce, returnTo: safeReturnTo });
  const encodedState = Buffer.from(statePayload, "utf8").toString("base64url");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID ?? "");
  authUrl.searchParams.set("redirect_uri", getRedirectUri(request));
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", getScopesForMode(scopeMode).join(" "));
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("include_granted_scopes", "true");
  // Prompt consent on initial sign-in or incremental upgrade so refresh_token is issued reliably
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", encodedState);

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, nonce, cookieOptions(600));
  return response;
}

