import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";
import { tagStats } from "@/lib/hashtags";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const snap = await db().collection("posts").where("status", "==", "published").get();
  const all = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];

  // Optional filters: ?platform=youtube&days=30 (by publish date). Without them everything is included, as before.
  const onlyPlatform = req.nextUrl.searchParams.get("platform") ?? "";
  const days = Math.max(Number(req.nextUrl.searchParams.get("days")) || 0, 0);
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const inRange = all.filter((p) => (p.publishedAt ?? p.scheduledAt ?? 0) >= since);
  const posts = onlyPlatform ? inRange.filter((p) => p.platform === onlyPlatform) : inRange;
  const allViews = inRange.reduce((n, p) => n + (p.metrics?.views ?? 0), 0);
  const titles = new Map<string, string>();
  // newest publish wins if the same video went out under several titles
  [...posts].sort((a, b) => (a.publishedAt ?? 0) - (b.publishedAt ?? 0)).forEach((p) => { if (p.title) titles.set(p.videoId, p.title); });

  const platform: Record<string, { posts: number; views: number; likes: number; comments: number }> = {};
  const video: Record<string, { videoId: string; posts: number; views: number; likes: number; comments: number }> = {};
  for (const p of posts) {
    const m = p.metrics ?? { views: 0, likes: 0, comments: 0 };
    const a = (platform[p.platform] ??= { posts: 0, views: 0, likes: 0, comments: 0 });
    a.posts++; a.views += m.views; a.likes += m.likes; a.comments += m.comments;
    const v = (video[p.videoId] ??= { videoId: p.videoId, posts: 0, views: 0, likes: 0, comments: 0 });
    v.posts++; v.views += m.views; v.likes += m.likes; v.comments += m.comments;
  }
  const names = new Map<string, string>();
  const vs = await db().collection("videos").get();
  vs.docs.forEach((d) => names.set(d.id, d.get("name")));

  return NextResponse.json({
    availablePlatforms: [...new Set(all.map((p) => p.platform))].sort(),
    allViews,
    hashtags: tagStats(posts).slice(0, 20),
    // one point per published post, so the page can chart views by publish date
    points: posts.map((p) => ({ platform: p.platform, at: p.publishedAt ?? p.scheduledAt, views: p.metrics?.views ?? 0 })),
    platforms: Object.entries(platform).map(([name, s]) => ({
      name, ...s, avgViews: s.posts ? Math.round(s.views / s.posts) : 0,
      engagement: s.views ? +(((s.likes + s.comments) / s.views) * 100).toFixed(2) : 0,
    })),
    topVideos: Object.values(video).sort((a, b) => b.views - a.views).slice(0, 10)
      .map((v) => ({ ...v, name: titles.get(v.videoId) ?? names.get(v.videoId) ?? v.videoId })),
  });
}
