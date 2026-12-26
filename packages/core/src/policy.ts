import type { Account, Platform } from "./types";
import { db } from "./firebase";

/**
 * Conservative defaults, kept BELOW the platforms' hard limits so accounts stay healthy.
 * Hard limits to remember:
 *  - YouTube Data API: uploads have their own daily quota per project (100 by default since June 2026). Check yours in Google Cloud Console.
 *  - Instagram API publishing: about 50 posts / 24h per account
 *  - Reddit: self-promotion is policed by each subreddit and by Reddit spam filters; keep volume low
 *  - Edit these after you check each platform's current docs.
 */
export const DEFAULTS: Record<Platform, { dailyCap: number; minGapMinutes: number }> = {
  youtube:   { dailyCap: 3,  minGapMinutes: 120 },
  instagram: { dailyCap: 3,  minGapMinutes: 120 },
  facebook:  { dailyCap: 4,  minGapMinutes: 90 },
  x:         { dailyCap: 5,  minGapMinutes: 60 },
  reddit:    { dailyCap: 2,  minGapMinutes: 240 },
};

/** Project-wide YouTube budget guard (all channels share one API quota). Override with the YOUTUBE_PROJECT_DAILY_UPLOADS environment variable. */
export const YOUTUBE_PROJECT_DAILY_UPLOADS = 5;

function youtubeDailyUploads() {
  const n = Number(process.env.YOUTUBE_PROJECT_DAILY_UPLOADS);
  return Number.isInteger(n) && n > 0 ? n : YOUTUBE_PROJECT_DAILY_UPLOADS;
}

export async function canPostNow(account: Account, now = Date.now()): Promise<{ ok: true } | { ok: false; retryAt: number; reason: string }> {
  const dayAgo = now - 24 * 3600 * 1000;
  const snap = await db().collection("posts")
    .where("accountId", "==", account.id)
    .where("publishedAt", ">=", dayAgo)
    .get();
  const times = snap.docs.map((d) => d.get("publishedAt") as number).sort((a, b) => a - b);

  if (times.length >= account.dailyCap) {
    return { ok: false, retryAt: times[0] + 24 * 3600 * 1000 + 60_000, reason: `daily cap of ${account.dailyCap} reached` };
  }
  const last = times[times.length - 1];
  if (last && now - last < account.minGapMinutes * 60_000) {
    return { ok: false, retryAt: last + account.minGapMinutes * 60_000 + 30_000, reason: `minimum gap of ${account.minGapMinutes} min` };
  }
  if (account.platform === "youtube") {
    const all = await db().collection("posts").where("platform", "==", "youtube").where("publishedAt", ">=", dayAgo).get();
    if (all.size >= youtubeDailyUploads()) {
      return { ok: false, retryAt: now + 3600_000, reason: "YouTube project quota budget reached" };
    }
  }
  return { ok: true };
}
