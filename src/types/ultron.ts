export type MemoryCategory =
  | "name"
  | "goals"
  | "preferences"
  | "people"
  | "tasks"
  | "meetings";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  keywords?: string[];
  source: "auto" | "manual" | "meeting";
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  htmlLink?: string;
  isAllDay?: boolean;
}

export interface CalendarIntent {
  action: "create_event";
  summary: string;
  startIso: string;
  endIso: string;
  description?: string;
  location?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  language?: "en" | "hinglish";
  memoriesSaved?: string[];
  calendarCreated?: CalendarEventItem;
  pendingCalendarIntent?: CalendarIntent;
  needsCalendarWriteScope?: boolean;
}

export interface GoogleAuthStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  name?: string;
  picture?: string;
  scopes: string[];
  hasCalendarRead: boolean;
  hasCalendarWrite: boolean;
  hasYouTubeRead: boolean;
  hasYouTubeWrite: boolean;
}

export interface YouTubeChannelStats {
  id: string;
  title: string;
  customUrl?: string;
  thumbnail?: string;
  subscriberCount: string;
  viewCount: string;
  videoCount: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail?: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  authorDisplayName: string;
  authorProfileImageUrl?: string;
  textOriginal: string;
  likeCount: number;
  publishedAt: string;
}

export interface VideoIdeaSuggestion {
  title: string;
  hook: string;
  angle: string;
}

export interface CommentReplyDraft {
  commentId: string;
  videoId: string;
  authorName: string;
  originalComment: string;
  draftReply: string;
  status: "pending" | "approved" | "posted" | "dismissed";
}

export interface MeetingSummaryResult {
  title: string;
  summary: string;
  decisions: string[];
  actionItems: string[];
  memoryFacts: Array<{
    category: MemoryCategory;
    content: string;
  }>;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MorningBriefResult {
  generatedAt: string;
  disclaimer: "General info, not investment advice";
  greeting: string;
  spokenScript: string;
  calendarSummary: string;
  calendarEvents: CalendarEventItem[];
  youtubeSummary: string;
  youtubeStats: YouTubeChannelStats | null;
  marketBrief: string;
  watchlist: string[];
  sources: GroundingSource[];
}

export type CoreMode = "idle" | "listening" | "wake" | "thinking" | "speaking" | "meeting";

export interface HealthStatus {
  gemini: boolean;
  elevenlabs: boolean;
  googleOAuth: boolean;
}

