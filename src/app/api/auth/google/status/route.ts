import { NextResponse } from "next/server";
import {
  buildGoogleStatus,
  cookieOptions,
  getGoogleSession,
  GOOGLE_SESSION_COOKIE,
} from "@/lib/google-oauth";

export async function GET() {
  const { session, refreshedCookieValue } = await getGoogleSession();
  const status = buildGoogleStatus(session);

  const response = NextResponse.json(status);
  if (refreshedCookieValue) {
    response.cookies.set(GOOGLE_SESSION_COOKIE, refreshedCookieValue, cookieOptions());
  }
  return response;
}

