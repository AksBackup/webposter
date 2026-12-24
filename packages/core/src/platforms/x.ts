import { createHash, randomBytes } from "crypto";
import { Readable } from "stream";
import { db } from "../firebase";
import { decrypt, encrypt } from "../crypto";
import { toTempFile } from "../tmpfile";
import type { Publisher } from "./types";
import type { Account } from "../types";

const API = "https://api.x.com/2";
export const X_SCOPES = "tweet.read tweet.write users.read media.write offline.access";

export const xConfigured = () => Boolean(process.env.X_CLIENT_ID && process.env.X_CLIENT_SECRET);
const basic = () => Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString("base64");

export function makePkce() {
  const verifier = randomBytes(48).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

/** Exchanges an auth code (connect flow) or a refresh token for tokens. */
export async function xToken(params: Record<string, string>) {
  const res = await fetch(`${API}/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic()}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.X_CLIENT_ID!, ...params }),
  });
  const b: any = await res.json().catch(() => ({}));
  if (!res.ok || !b.access_token) throw new Error(`X token error: ${b.error_description ?? b.error ?? res.status}${b.error === "invalid_request" || b.error === "invalid_grant" ? " (invalid_grant)" : ""}`);
  return b as { access_token: string; refresh_token?: string };
}

/** X refresh tokens are single use: every refresh returns a new one, which must be saved straight away. */
async function accessToken(a: Account): Promise<string> {
  if (!xConfigured()) throw new Error("X_CLIENT_ID / X_CLIENT_SECRET are not set");
  if (!a.encRefreshToken) throw new Error("account has no refresh token (invalid_grant)");
  const t = await xToken({ grant_type: "refresh_token", refresh_token: decrypt(a.encRefreshToken) });
  if (t.refresh_token) await db().collection("accounts").doc(a.id).update({ encRefreshToken: encrypt(t.refresh_token) });
  return t.access_token;
}

async function call(path: string, token: string, init: RequestInit & { json?: unknown } = {}) {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, ...(init.headers as any) };
  let body = init.body;
  if (init.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(init.json); }
  const res = await fetch(`${API}${path}`, { ...init, headers, body });
  const b: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`X API ${path}: ${b.detail ?? b.title ?? b.errors?.[0]?.message ?? res.status}`);
  return b;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const x: Publisher = {
  async publish({ account, post, video, mimeType }) {
    if (!video) throw new Error("no video stream");
    const t = await accessToken(account);
    const tmp = await toTempFile(video);
    try {
      // 1) chunked video upload: initialize, append 4 MB segments, finalize, wait for processing
      const init = await call("/media/upload/initialize", t, { method: "POST", json: { media_type: mimeType || "video/mp4", total_bytes: tmp.size, media_category: "tweet_video" } });
      const mediaId: string = init.data?.id ?? init.id;
      if (!mediaId) throw new Error("X returned no media id");
      const SEG = 4 * 1024 * 1024;
      let index = 0, buf: Buffer[] = [], len = 0;
      const flush = async () => {
        if (!len) return;
        const fd = new FormData();
        fd.append("segment_index", String(index));
        fd.append("media", new Blob([Buffer.concat(buf)]), "chunk");
        await call(`/media/upload/${mediaId}/append`, t, { method: "POST", body: fd });
        index++; buf = []; len = 0;
      };
      for await (const chunk of tmp.stream() as Readable) {
        buf.push(chunk as Buffer); len += (chunk as Buffer).length;
        if (len >= SEG) await flush();
      }
      await flush();
      let fin = await call(`/media/upload/${mediaId}/finalize`, t, { method: "POST" });
      for (let i = 0; i < 60; i++) {
        const info = (fin.data ?? fin).processing_info;
        if (!info || info.state === "succeeded") break;
        if (info.state === "failed") throw new Error(`X video processing failed: ${info.error?.message ?? "unknown"}`);
        await sleep(Math.max(2, info.check_after_secs ?? 5) * 1000);
        fin = await call(`/media/upload?media_id=${mediaId}&command=STATUS`, t);
      }

      // 2) the post
      const text = [post.title, post.caption].filter(Boolean).join("\n\n").slice(0, 280);
      const tw = await call("/tweets", t, { method: "POST", json: { text, media: { media_ids: [mediaId] } } });
      const id = tw.data?.id;
      if (!id) throw new Error("X returned no post id");
      return { platformPostId: id };
    } finally {
      await tmp.cleanup();
    }
  },

  async fetchMetrics(account, ids) {
    const t = await accessToken(account);
    const out: Record<string, { views: number; likes: number; comments: number }> = {};
    for (let i = 0; i < ids.length; i += 100) {
      const r = await call(`/tweets?ids=${ids.slice(i, i + 100).join(",")}&tweet.fields=public_metrics`, t);
      for (const tw of r.data ?? []) {
        const m = tw.public_metrics ?? {};
        out[tw.id] = { views: m.impression_count ?? 0, likes: m.like_count ?? 0, comments: m.reply_count ?? 0 };
      }
    }
    return out;
  },
};
