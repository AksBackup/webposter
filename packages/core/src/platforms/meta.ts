import { Readable } from "stream";
import { decrypt } from "../crypto";
import { toTempFile } from "../tmpfile";
import type { Publisher } from "./types";
import type { Account } from "../types";

/** Meta Graph API version. Meta retires old versions roughly every two years: check developers.facebook.com/docs/graph-api/changelog and bump via env. */
export const GRAPH = process.env.META_GRAPH_VERSION ?? "v23.0";
const base = `https://graph.facebook.com/${GRAPH}`;

async function graph(path: string, token: string, params: Record<string, string> = {}, method: "GET" | "POST" = "POST") {
  const qs = new URLSearchParams({ ...params, access_token: token });
  const res = await fetch(method === "GET" ? `${base}${path}?${qs}` : `${base}${path}`, {
    method,
    ...(method === "POST" ? { body: qs, headers: { "Content-Type": "application/x-www-form-urlencoded" } } : {}),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error ?? {};
    // code 190 = token expired/invalid -> worker flips the account to needs_reauth via this text
    throw new Error(`Meta API ${path}: ${e.message ?? res.status}${e.code === 190 ? " (invalid_grant: token expired)" : ""}`);
  }
  return body;
}

/** Uploads the file using Meta's resumable upload endpoint (no public URL needed). */
async function resumableUpload(uploadUrl: string, token: string, input: { video: Readable }) {
  const tmp = await toTempFile(input.video);
  try {
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `OAuth ${token}`, offset: "0", file_size: String(tmp.size),
        // Meta rejects a streamed body unless both lengths are given
        "Content-Length": String(tmp.size), "X-Entity-Length": String(tmp.size),
      },
      body: Readable.toWeb(tmp.stream()) as any,
      // @ts-expect-error Node's fetch needs this for streamed bodies
      duplex: "half",
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false || body.error) throw new Error(`Meta upload failed: ${body.error?.message ?? body.debug_info?.message ?? res.status}`);
  } finally {
    await tmp.cleanup();
  }
}

const token = (a: Account) => {
  if (!a.encRefreshToken) throw new Error("account has no token (invalid_grant)");
  return decrypt(a.encRefreshToken);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Public address of a published Reel. Instagram and Facebook do not allow building it from the id alone. */
export async function metaPermalink(account: Account, id: string): Promise<string | undefined> {
  if (account.platform === "instagram") return (await graph(`/${id}`, token(account), { fields: "permalink" }, "GET")).permalink;
  const path: string | undefined = (await graph(`/${id}`, token(account), { fields: "permalink_url" }, "GET")).permalink_url;
  return path ? new URL(path, "https://www.facebook.com").href : undefined;
}

export const instagram: Publisher = {
  /** Publishes a Reel. Needs an Instagram Business/Creator account linked to a Facebook Page. */
  async publish({ account, post, video }) {
    if (!video) throw new Error("no video stream");
    const t = token(account), ig = account.externalId!;
    const caption = [post.title, post.caption].filter(Boolean).join("\n\n").slice(0, 2200);
    const c = await graph(`/${ig}/media`, t, { media_type: "REELS", upload_type: "resumable", caption, share_to_feed: "true" });
    await resumableUpload(c.uri, t, { video });
    for (let i = 0; i < 60; i++) {            // up to ~10 minutes of processing
      const s = await graph(`/${c.id}`, t, { fields: "status_code,status" }, "GET");
      if (s.status_code === "FINISHED") break;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram processing failed: ${s.status ?? s.status_code}`);
      await sleep(10_000);
    }
    const p = await graph(`/${ig}/media_publish`, t, { creation_id: c.id });
    return { platformPostId: p.id };
  },

  async fetchMetrics(account, ids) {
    const t = token(account), out: Record<string, { views: number; likes: number; comments: number }> = {};
    for (const id of ids) {
      try {
        const r = await graph(`/${id}/insights`, t, { metric: "views,likes,comments" }, "GET");
        const v = (n: string) => Number(r.data?.find((m: any) => m.name === n)?.values?.[0]?.value ?? 0);
        out[id] = { views: v("views"), likes: v("likes"), comments: v("comments") };
      } catch { /* metric unavailable for this media: skip */ }
    }
    return out;
  },
};

export const facebook: Publisher = {
  /** Publishes a Page Reel. */
  async publish({ account, post, video }) {
    if (!video) throw new Error("no video stream");
    const t = token(account), page = account.externalId!;
    const start = await graph(`/${page}/video_reels`, t, { upload_phase: "start" });
    await resumableUpload(start.upload_url, t, { video });
    const description = [post.title, post.caption].filter(Boolean).join("\n\n").slice(0, 5000);
    await graph(`/${page}/video_reels`, t, { upload_phase: "finish", video_id: start.video_id, video_state: "PUBLISHED", description });
    return { platformPostId: start.video_id };
  },

  async fetchMetrics(account, ids) {
    const t = token(account), out: Record<string, { views: number; likes: number; comments: number }> = {};
    for (const id of ids) {
      try {
        const r = await graph(`/${id}`, t, { fields: "likes.summary(true).limit(0),comments.summary(true).limit(0)" }, "GET");
        let views = 0;
        try {
          const i = await graph(`/${id}/video_insights`, t, { metric: "total_video_views" }, "GET");
          views = Number(i.data?.[0]?.values?.[0]?.value ?? 0);
        } catch { /* views unavailable */ }
        out[id] = { views, likes: r.likes?.summary?.total_count ?? 0, comments: r.comments?.summary?.total_count ?? 0 };
      } catch { /* skip */ }
    }
    return out;
  },
};
