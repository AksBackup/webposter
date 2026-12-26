import { google } from "googleapis";
import { oauthClient } from "../google-oauth";
import { decrypt } from "../crypto";
import type { Publisher } from "./types";
import type { Account } from "../types";

function yt(account: Account) {
  if (!account.encRefreshToken) throw new Error("account has no refresh token");
  const auth = oauthClient();
  auth.setCredentials({ refresh_token: decrypt(account.encRefreshToken) });
  return google.youtube({ version: "v3", auth });
}

export const youtube: Publisher = {
  async publish({ account, post, video, mimeType, thumbnail }) {
    if (!video) throw new Error("no video stream");
    const res = await yt(account).videos.insert({
      part: ["snippet", "status"],
      notifySubscribers: false,
      requestBody: {
        snippet: { title: post.title.slice(0, 100), description: post.caption.slice(0, 5000) },
        status: {
          privacyStatus: post.privacy,
          selfDeclaredMadeForKids: false,
          // Declares realistic synthetic media. Set per post from the "AI generated" toggle.
          containsSyntheticMedia: post.aiGenerated,
        } as any,
      },
      media: { mimeType, body: video },
    });
    if (!res.data.id) throw new Error("YouTube returned no video id");
    // The video is already live at this point, so a thumbnail problem must never fail (and re-upload) the post.
    let thumbnailError: string | undefined;
    if (thumbnail) {
      try {
        await yt(account).thumbnails.set({ videoId: res.data.id, media: { mimeType: thumbnail.mimeType, body: thumbnail.body } });
      } catch (e: any) {
        thumbnailError = String(e?.message ?? e);
      }
    }
    return { platformPostId: res.data.id, thumbnailError };
  },

  async fetchMetrics(account, ids) {
    const out: Record<string, { views: number; likes: number; comments: number }> = {};
    for (let i = 0; i < ids.length; i += 50) {
      const res = await yt(account).videos.list({ part: ["statistics"], id: ids.slice(i, i + 50) });
      for (const v of res.data.items ?? []) {
        out[v.id!] = {
          views: Number(v.statistics?.viewCount ?? 0),
          likes: Number(v.statistics?.likeCount ?? 0),
          comments: Number(v.statistics?.commentCount ?? 0),
        };
      }
    }
    return out;
  },
};
