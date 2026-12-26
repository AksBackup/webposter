export type Platform = "youtube" | "instagram" | "facebook" | "x" | "reddit";
export type VideoStatus = "library" | "used" | "archived";
export type PostStatus = "scheduled" | "publishing" | "published" | "failed" | "cancelled";

export interface Account {
  id: string;
  platform: Platform;
  displayName: string;
  externalId?: string;          // channel id / page id / ig user id
  encRefreshToken?: string;     // AES-GCM encrypted: refresh token (YouTube, Reddit) or long-lived page token (Meta)
  dailyCap: number;             // max posts per rolling day for this account
  minGapMinutes: number;        // minimum spacing between posts
  status: "active" | "paused" | "needs_reauth";
  createdAt: number;
}

export interface Video {
  id: string;
  driveFileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  status: VideoStatus;
  source: "drive" | "ai";
  usageCount: number;
  createdAt: number;
  lastUsedAt?: number;
}

export interface Post {
  id: string;
  videoId: string;
  accountId: string;
  platform: Platform;
  title: string;
  caption: string;
  privacy: "public" | "unlisted" | "private";
  aiGenerated: boolean;          // sets the platform's AI-content disclosure where supported
  subreddit?: string;            // Reddit only
  linkUrl?: string;              // Reddit only: link to share. Blank = reuse a published YouTube link for the same video, else a text post
  scheduledAt: number;           // epoch ms
  status: PostStatus;
  attempts: number;
  thumbnailFileId?: string;      // Drive file id of a custom thumbnail (YouTube only)
  thumbnailError?: string;       // set if the video published but the thumbnail was rejected
  platformPostId?: string;
  publishedAt?: number;
  error?: string;
  metrics?: { views: number; likes: number; comments: number; shares?: number };
  metricsAt?: number;
  createdBy: string;
}

/** Auto-queue rule: at each time of day, post the next unused library video to these accounts. */
export interface Rule {
  id: string;
  name: string;
  accountIds: string[];
  timesOfDay: string[];          // "HH:mm" in the rule's timezone
  timezone: string;              // IANA, e.g. "Asia/Kolkata"
  privacy: "public" | "unlisted" | "private";
  caption: string;
  enabled: boolean;
  fired: string[];               // recent "YYYY-MM-DD_HH:mm" slots already handled
  lastError?: string;
  lastRunAt?: number;
  createdAt: number;
}
