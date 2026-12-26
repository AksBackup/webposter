import type { Readable } from "stream";
import type { Account, Post } from "../types";

export interface PublishInput {
  account: Account;
  post: Post;
  /** Absent for publishers with needsVideo === false (Reddit link posts). */
  video?: Readable;
  mimeType: string;
  videoSize: number;
  /** Published URL of the same video on another platform, if any. Used by Reddit link posts. */
  siblingUrl?: string;
  /** Custom thumbnail chosen on the Schedule page (YouTube only). */
  thumbnail?: { body: Readable; mimeType: string };
}

export interface Publisher {
  /** false = the publisher does not upload the video file (it is not downloaded, and not moved to Used). */
  needsVideo?: boolean;
  publish(input: PublishInput): Promise<{ platformPostId: string; thumbnailError?: string }>;
  fetchMetrics?(account: Account, platformPostIds: string[]): Promise<Record<string, { views: number; likes: number; comments: number }>>;
}
