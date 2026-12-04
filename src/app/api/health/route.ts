import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/gemini";
import { isGoogleOAuthConfigured } from "@/lib/google-oauth";
import type { HealthStatus } from "@/types/ultron";

export async function GET() {
  // Ensure request-time evaluation when cacheComponents is enabled
  await headers();

  const status: HealthStatus = {
    gemini: isGeminiConfigured(),
    elevenlabs: Boolean(
      process.env.ELEVENLABS_API_KEY?.trim() &&
        process.env.ELEVENLABS_VOICE_ID?.trim()
    ),
    googleOAuth: isGoogleOAuthConfigured(),
  };

  return NextResponse.json(status);
}

