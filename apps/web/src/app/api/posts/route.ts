import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";
import { withLinks } from "@/lib/post-links";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  // ?limit= lets "Load more" reach older history; 200 as before when not given
  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit")) || 200, 1), 2000);
  const snap = await db().collection("posts").orderBy("scheduledAt", "desc").limit(limit).get();
  return NextResponse.json({ posts: await withLinks(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
}

/** Schedule one video to one or more accounts. Body: { videoId, accountIds[], title, caption, privacy, aiGenerated, scheduledAt } */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const b = await req.json();
  const when = Number(b.scheduledAt);
  if (!b.videoId || !Array.isArray(b.accountIds) || !b.accountIds.length) return NextResponse.json({ error: "pick a video and at least one account" }, { status: 400 });
  if (!b.title?.trim()) return NextResponse.json({ error: "title is required" }, { status: 400 });
  if (!Number.isFinite(when) || when < Date.now() - 60_000) return NextResponse.json({ error: "schedule time must be in the future" }, { status: 400 });
  if (!["public", "unlisted", "private"].includes(b.privacy)) return NextResponse.json({ error: "invalid privacy" }, { status: 400 });

  const video = await db().collection("videos").doc(b.videoId).get();
  if (!video.exists) return NextResponse.json({ error: "video not found" }, { status: 404 });

  let thumbnailFileId = "";
  if (b.thumbnailFileId) {
    const thumb = await db().collection("thumbnails").doc(String(b.thumbnailFileId)).get();
    if (!thumb.exists) return NextResponse.json({ error: "thumbnail not found, upload it again" }, { status: 400 });
    thumbnailFileId = thumb.id;
  }

  const stagger = Math.min(Math.max(Number(b.staggerMinutes) || 0, 0), 240);
  let offset = 0;
  const created: string[] = [];
  const skipped: string[] = [];
  for (const accountId of b.accountIds as string[]) {
    const acc = await db().collection("accounts").doc(accountId).get();
    if (!acc.exists) continue;
    if (acc.get("platform") === "reddit" && !String(b.subreddit ?? "").trim()) return NextResponse.json({ error: "enter a subreddit for Reddit posts" }, { status: 400 });
    if (b.linkUrl && !/^https?:\/\//i.test(b.linkUrl)) return NextResponse.json({ error: "link must start with http:// or https://" }, { status: 400 });
    // block duplicates: already posted, or already queued, for this video + account
    const posted = await db().collection("usage").doc(`${b.videoId}_${accountId}`).get();
    const queued = await db().collection("posts").where("videoId", "==", b.videoId).where("accountId", "==", accountId).where("status", "in", ["scheduled", "publishing"]).limit(1).get();
    if (posted.exists || !queued.empty) { skipped.push(acc.get("displayName")); continue; }
    const ref = await db().collection("posts").add({
      videoId: b.videoId, accountId, platform: acc.get("platform"),
      title: String(b.title).slice(0, 100), caption: String(b.caption ?? "").slice(0, 5000),
      privacy: b.privacy, aiGenerated: Boolean(b.aiGenerated),
      ...(acc.get("platform") === "reddit" ? { subreddit: String(b.subreddit).trim(), linkUrl: b.linkUrl ? String(b.linkUrl) : "" } : {}),
      ...(thumbnailFileId && acc.get("platform") === "youtube" ? { thumbnailFileId } : {}),
      scheduledAt: when + offset, status: "scheduled", attempts: 0, createdBy: user.uid, createdAt: Date.now(),
    });
    created.push(ref.id);
    if (stagger) offset += (Math.floor(Math.random() * stagger) + 1) * 60_000;
  }
  return NextResponse.json({ created: created.length, skipped });
}
