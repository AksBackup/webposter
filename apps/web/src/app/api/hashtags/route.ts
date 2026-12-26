import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";
import { parseTagList, tagStats } from "@/lib/hashtags";

/** The saved hashtag bank, best performing first. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const [bank, published] = await Promise.all([
    db().collection("hashtags").get(),
    db().collection("posts").where("status", "==", "published").get(),
  ]);
  const stats = new Map(tagStats(published.docs.map((d) => d.data())).map((s) => [s.tag, s]));
  const tags = bank.docs
    .map((d) => ({ tag: d.id, posts: stats.get(d.id)?.posts ?? 0, avgViews: stats.get(d.id)?.avgViews ?? 0 }))
    .sort((a, b) => b.avgViews - a.avgViews || b.posts - a.posts || a.tag.localeCompare(b.tag));
  return NextResponse.json({ tags });
}

/** Body: { tags: "ai, #marketing reels" } */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const b = await req.json();
  const tags = parseTagList(String(b.tags ?? "")).slice(0, 100);
  if (!tags.length) return NextResponse.json({ error: "enter at least one hashtag (letters, numbers or _)" }, { status: 400 });
  const batch = db().batch();
  for (const tag of tags) batch.set(db().collection("hashtags").doc(tag), { createdAt: Date.now(), createdBy: user.uid });
  await batch.commit();
  return NextResponse.json({ added: tags.length });
}

export async function DELETE(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const [tag] = parseTagList(req.nextUrl.searchParams.get("tag") ?? "");
  if (!tag) return NextResponse.json({ error: "no hashtag given" }, { status: 400 });
  await db().collection("hashtags").doc(tag).delete();
  return NextResponse.json({ ok: true });
}
