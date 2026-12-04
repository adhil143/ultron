import { NextResponse } from "next/server";
import { GOOGLE_SESSION_COOKIE } from "@/lib/google-oauth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(GOOGLE_SESSION_COOKIE);
  return response;
}

