import type {
  CalendarEventItem,
  CalendarIntent,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

export async function fetchTodayCalendarEvents(
  accessToken: string,
  timeZone = "Asia/Kolkata"
): Promise<CalendarEventItem[]> {
  // Compute start & end of today in the requested timezone using Intl
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  // Get offset string e.g. +05:30 or Z
  const tzOffsetParts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  }).formatToParts(now);
  const rawOffset =
    tzOffsetParts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+00:00";
  const offset = rawOffset === "GMT" ? "Z" : rawOffset.replace("GMT", "");

  const timeMin = `${dateParts}T00:00:00${offset}`;
  const timeMax = `${dateParts}T23:59:59${offset}`;

  const url = new URL(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events"
  );
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "20");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      description?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || "(Untitled Event)",
    start: ev.start?.dateTime || ev.start?.date || "",
    end: ev.end?.dateTime || ev.end?.date || "",
    location: ev.location,
    description: ev.description,
    htmlLink: ev.htmlLink,
    isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  intent: CalendarIntent,
  timeZone = "Asia/Kolkata"
): Promise<CalendarEventItem> {
  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: intent.summary,
        description: intent.description || "Scheduled by ULTRON",
        location: intent.location || undefined,
        start: { dateTime: intent.startIso, timeZone },
        end: { dateTime: intent.endIso, timeZone },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar create error (${res.status}): ${errText}`);
  }

  const ev = (await res.json()) as {
    id: string;
    summary?: string;
    location?: string;
    description?: string;
    htmlLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  };

  return {
    id: ev.id,
    summary: ev.summary || intent.summary,
    start: ev.start?.dateTime || intent.startIso,
    end: ev.end?.dateTime || intent.endIso,
    location: ev.location,
    description: ev.description,
    htmlLink: ev.htmlLink,
  };
}

export async function fetchYouTubeOverview(accessToken: string): Promise<{
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}> {
  const channelRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!channelRes.ok) {
    const errText = await channelRes.text();
    throw new Error(`YouTube channel error (${channelRes.status}): ${errText}`);
  }

  const channelData = (await channelRes.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
      contentDetails?: {
        relatedPlaylists?: { uploads?: string };
      };
    }>;
  };

  const first = channelData.items?.[0];
  if (!first) {
    return { channel: null, videos: [], comments: [] };
  }

  const channel: YouTubeChannelStats = {
    id: first.id,
    title: first.snippet?.title || "My Channel",
    customUrl: first.snippet?.customUrl,
    thumbnail:
      first.snippet?.thumbnails?.medium?.url ||
      first.snippet?.thumbnails?.default?.url,
    subscriberCount: first.statistics?.subscriberCount || "0",
    viewCount: first.statistics?.viewCount || "0",
    videoCount: first.statistics?.videoCount || "0",
  };

  const uploadsId = first.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) {
    return { channel, videos: [], comments: [] };
  }

  // Fetch latest 6 uploaded videos from uploads playlist (low quota cost)
  const playlistRes = await fetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=6`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!playlistRes.ok) {
    return { channel, videos: [], comments: [] };
  }

  const playlistData = (await playlistRes.json()) as {
    items?: Array<{
      contentDetails?: { videoId?: string };
    }>;
  };

  const videoIds = (playlistData.items ?? [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) {
    return { channel, videos: [], comments: [] };
  }

  const videosRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(videoIds.join(","))}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!videosRes.ok) {
    return { channel, videos: [], comments: [] };
  }

  const videosData = (await videosRes.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        publishedAt?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
      statistics?: {
        viewCount?: string;
        likeCount?: string;
        commentCount?: string;
      };
    }>;
  };

  const videos: YouTubeVideoItem[] = (videosData.items ?? []).map((v) => ({
    id: v.id,
    title: v.snippet?.title || "Untitled Video",
    publishedAt: v.snippet?.publishedAt || "",
    thumbnail:
      v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url,
    viewCount: v.statistics?.viewCount || "0",
    likeCount: v.statistics?.likeCount || "0",
    commentCount: v.statistics?.commentCount || "0",
  }));

  // Fetch top comments from up to 3 latest videos
  const commentRequests = videos.slice(0, 3).map(async (video) => {
    try {
      const cRes = await fetch(
        `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(video.id)}&order=relevance&maxResults=4`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!cRes.ok) return [];
      const cData = (await cRes.json()) as {
        items?: Array<{
          id: string;
          snippet?: {
            topLevelComment?: {
              id: string;
              snippet?: {
                authorDisplayName?: string;
                authorProfileImageUrl?: string;
                textOriginal?: string;
                likeCount?: number;
                publishedAt?: string;
              };
            };
          };
        }>;
      };

      const list: YouTubeCommentItem[] = [];
      for (const thread of cData.items ?? []) {
        const top = thread.snippet?.topLevelComment;
        if (!top?.snippet) continue;
        list.push({
          id: top.id,
          videoId: video.id,
          videoTitle: video.title,
          authorDisplayName: top.snippet.authorDisplayName || "Viewer",
          authorProfileImageUrl: top.snippet.authorProfileImageUrl,
          textOriginal: top.snippet.textOriginal || "",
          likeCount: top.snippet.likeCount ?? 0,
          publishedAt: top.snippet.publishedAt || "",
        });
      }
      return list;
    } catch {
      return [];
    }
  });

  const commentGroups = await Promise.all(commentRequests);
  const comments = commentGroups
    .flat()
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 8);

  return { channel, videos, comments };
}

export async function postYouTubeCommentReply(
  accessToken: string,
  parentId: string,
  textOriginal: string
): Promise<{ id: string }> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/comments?part=snippet",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          parentId,
          textOriginal,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouTube reply error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string };
  return { id: data.id };
}
