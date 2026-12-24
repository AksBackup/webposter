import { decrypt } from "../crypto";
import type { Publisher } from "./types";
import type { Account } from "../types";

const UA = process.env.REDDIT_USER_AGENT ?? "web:social-poster:1.0 (by /u/your_username)";

async function accessToken(a: Account): Promise<string> {
  if (!a.encRefreshToken) throw new Error("account has no refresh token (invalid_grant)");
  const basic = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: decrypt(a.encRefreshToken) }),
  });
  const b: any = await res.json().catch(() => ({}));
  if (!res.ok || !b.access_token) throw new Error(`Reddit token error: ${b.error ?? res.status}${b.error === "invalid_grant" ? " (invalid_grant)" : ""}`);
  return b.access_token;
}

/**
 * Reddit posts are LINK or TEXT posts, not native video uploads (Reddit's API has no simple video upload).
 * Link target: the post's linkUrl, else the already published URL of the same video (e.g. your YouTube upload).
 * With neither, a text post is made from the caption. The video file itself is not used, so it is not consumed.
 */
export const reddit: Publisher = {
  needsVideo: false,

  async publish({ account, post, siblingUrl }) {
    const sr = (post.subreddit ?? "").replace(/^\/?r\//i, "").trim();
    if (!sr) throw new Error("subreddit is required for Reddit posts");
    const url = post.linkUrl || siblingUrl;
    const t = await accessToken(account);
    const form = new URLSearchParams({
      api_type: "json", sr, title: post.title.slice(0, 300), resubmit: "true", sendreplies: "true",
      ...(url ? { kind: "link", url } : { kind: "self", text: post.caption }),
    });
    const res = await fetch("https://oauth.reddit.com/api/submit", {
      method: "POST", headers: { Authorization: `Bearer ${t}`, "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" }, body: form,
    });
    const b: any = await res.json().catch(() => ({}));
    const errs = b?.json?.errors;
    if (!res.ok || (Array.isArray(errs) && errs.length)) throw new Error(`Reddit submit failed: ${errs?.map((e: string[]) => e.join(" ")).join("; ") || res.status}`);
    const name = b?.json?.data?.name as string | undefined;       // e.g. t3_abc123
    if (!name) throw new Error("Reddit returned no post id");
    return { platformPostId: name };
  },

  /** Reddit does not expose view counts: views stay 0, likes = score. */
  async fetchMetrics(account, ids) {
    const t = await accessToken(account);
    const res = await fetch(`https://oauth.reddit.com/api/info?id=${ids.join(",")}`, { headers: { Authorization: `Bearer ${t}`, "User-Agent": UA } });
    const b: any = await res.json().catch(() => ({}));
    const out: Record<string, { views: number; likes: number; comments: number }> = {};
    for (const c of b?.data?.children ?? []) out[c.data.name] = { views: 0, likes: c.data.score ?? 0, comments: c.data.num_comments ?? 0 };
    return out;
  },
};
