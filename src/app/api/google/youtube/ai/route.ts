import { Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  formatMemoriesForPrompt,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  ULTRON_SYSTEM_CORE,
} from "@/lib/gemini";
import type {
  MemoryItem,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

const YOUTUBE_AI_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    videoIdeas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          hook: { type: Type.STRING },
          angle: { type: Type.STRING },
        },
        required: ["title", "hook", "angle"],
      },
    },
    commentReplyDrafts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          commentId: { type: Type.STRING },
          draftReply: { type: Type.STRING },
        },
        required: ["commentId", "draftReply"],
      },
    },
  },
  required: ["videoIdeas", "commentReplyDrafts"],
};

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is missing." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      channel: YouTubeChannelStats | null;
      videos: YouTubeVideoItem[];
      comments: YouTubeCommentItem[];
      memories?: MemoryItem[];
    };

    const prompt = `Boss's YouTube Channel:
${
  body.channel
    ? `${body.channel.title} | Subscribers: ${body.channel.subscriberCount} | Views: ${body.channel.viewCount} | Videos: ${body.channel.videoCount}`
    : "No channel details"
}

Latest Videos:
${
  body.videos.length > 0
    ? body.videos
        .map(
          (v) =>
            `- "${v.title}" (${v.viewCount} views, ${v.likeCount} likes, ${v.commentCount} comments)`
        )
        .join("\n")
    : "None"
}

Top Comments needing drafts:
${
  body.comments.length > 0
    ? body.comments
        .slice(0, 5)
        .map(
          (c) =>
            `- commentId="${c.id}" on "${c.videoTitle}" by ${c.authorDisplayName}: "${c.textOriginal}"`
        )
        .join("\n")
    : "None"
}

Boss's Memories:
${formatMemoriesForPrompt(body.memories ?? [])}

Tasks:
1. Suggest 4 high-CTR video ideas & punchy titles tailored to this channel's niche and Boss's goals.
2. Draft concise, authentic replies for each commentId listed above (friendly, sharp creator tone, never spammy).`;

    const ai = getGeminiClient();
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: ULTRON_SYSTEM_CORE,
        responseMimeType: "application/json",
        responseSchema: YOUTUBE_AI_SCHEMA,
        temperature: 0.75,
      },
    });

    const parsed = JSON.parse(res.text ?? "{}") as {
      videoIdeas?: Array<{ title: string; hook: string; angle: string }>;
      commentReplyDrafts?: Array<{ commentId: string; draftReply: string }>;
    };

    const drafts = (parsed.commentReplyDrafts ?? [])
      .map((d) => {
        const orig = body.comments.find((c) => c.id === d.commentId);
        if (!orig) return null;
        return {
          commentId: orig.id,
          videoId: orig.videoId,
          authorName: orig.authorDisplayName,
          originalComment: orig.textOriginal,
          draftReply: d.draftReply,
          status: "pending" as const,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return NextResponse.json({
      videoIdeas: parsed.videoIdeas ?? [],
      commentReplyDrafts: drafts,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to generate YouTube suggestions.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

