import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const snap = await db().collection("posts").where("status", "==", "published").get();
  const posts = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];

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
    platforms: Object.entries(platform).map(([name, s]) => ({
      name, ...s, avgViews: s.posts ? Math.round(s.views / s.posts) : 0,
      engagement: s.views ? +(((s.likes + s.comments) / s.views) * 100).toFixed(2) : 0,
    })),
    topVideos: Object.values(video).sort((a, b) => b.views - a.views).slice(0, 10)
      .map((v) => ({ ...v, name: names.get(v.videoId) ?? v.videoId })),
  });
}
