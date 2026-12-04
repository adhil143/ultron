import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { decryptJson, encryptJson } from "@/lib/auth-crypto";
import type { GoogleAuthStatus } from "@/types/ultron";

export const GOOGLE_SESSION_COOKIE = "ultron_google_session";
export const GOOGLE_OAUTH_STATE_COOKIE = "ultron_google_state";

export const SCOPE_OPENID = "openid";
export const SCOPE_EMAIL = "email";
export const SCOPE_PROFILE = "profile";
export const SCOPE_YOUTUBE_READ = "https://www.googleapis.com/auth/youtube.readonly";
export const SCOPE_YOUTUBE_WRITE = "https://www.googleapis.com/auth/youtube.force-ssl";
export const SCOPE_CALENDAR_READ = "https://www.googleapis.com/auth/calendar.readonly";
export const SCOPE_CALENDAR_WRITE = "https://www.googleapis.com/auth/calendar.events";

export const INITIAL_READONLY_SCOPES = [
  SCOPE_OPENID,
  SCOPE_EMAIL,
  SCOPE_PROFILE,
  SCOPE_YOUTUBE_READ,
  SCOPE_CALENDAR_READ,
];

export type ScopeMode = "readonly" | "calendar_write" | "youtube_write";

export interface GoogleSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  scopes: string[];
  email?: string;
  name?: string;
  picture?: string;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export function getRedirectUri(request: NextRequest): string {
  return `${getAppOrigin(request)}/api/auth/google/callback`;
}

export function getScopesForMode(mode: ScopeMode): string[] {
  if (mode === "calendar_write") {
    return [...INITIAL_READONLY_SCOPES, SCOPE_CALENDAR_WRITE];
  }
  if (mode === "youtube_write") {
    return [...INITIAL_READONLY_SCOPES, SCOPE_YOUTUBE_WRITE];
  }
  return INITIAL_READONLY_SCOPES;
}

export function hasScope(scopes: string[], target: string): boolean {
  return scopes.includes(target);
}

export function cookieOptions(maxAgeSeconds = 60 * 60 * 24 * 30) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function getGoogleSession(): Promise<{
  session: GoogleSession | null;
  refreshedCookieValue?: string;
}> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GOOGLE_SESSION_COOKIE)?.value;
  if (!raw) return { session: null };

  const session = decryptJson<GoogleSession>(raw);
  if (!session || !session.accessToken) return { session: null };

  // Refresh if expired or within 90s of expiry
  if (Date.now() >= session.expiresAt - 90_000) {
    if (!session.refreshToken || !isGoogleOAuthConfigured()) {
      return { session: null };
    }

    const refreshed = await refreshAccessToken(session.refreshToken);
    if (!refreshed) {
      return { session: null };
    }

    const updated: GoogleSession = {
      ...session,
      accessToken: refreshed.access_token,
      expiresAt: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
      scopes: refreshed.scope ? refreshed.scope.split(" ") : session.scopes,
    };

    return {
      session: updated,
      refreshedCookieValue: encryptJson(updated),
    };
  }

  return { session };
}

async function refreshAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expires_in?: number;
  scope?: string;
} | null> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!res.ok) return null;
    return (await res.json()) as {
      access_token: string;
      expires_in?: number;
      scope?: string;
    };
  } catch {
    return null;
  }
}

export function buildGoogleStatus(session: GoogleSession | null): GoogleAuthStatus {
  const configured = isGoogleOAuthConfigured();
  if (!session) {
    return {
      configured,
      connected: false,
      scopes: [],
      hasCalendarRead: false,
      hasCalendarWrite: false,
      hasYouTubeRead: false,
      hasYouTubeWrite: false,
    };
  }

  const scopes = session.scopes ?? [];
  return {
    configured,
    connected: true,
    email: session.email,
    name: session.name,
    picture: session.picture,
    scopes,
    hasCalendarRead:
      hasScope(scopes, SCOPE_CALENDAR_READ) || hasScope(scopes, SCOPE_CALENDAR_WRITE),
    hasCalendarWrite: hasScope(scopes, SCOPE_CALENDAR_WRITE),
    hasYouTubeRead:
      hasScope(scopes, SCOPE_YOUTUBE_READ) || hasScope(scopes, SCOPE_YOUTUBE_WRITE),
    hasYouTubeWrite: hasScope(scopes, SCOPE_YOUTUBE_WRITE),
  };
}

