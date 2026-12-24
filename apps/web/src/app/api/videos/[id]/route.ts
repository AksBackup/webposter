import { NextRequest, NextResponse } from "next/server";
import { db, deleteFile } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

/** Deletes the video from Drive and from the app. Refuses if it still has scheduled posts. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const ref = db().collection("videos").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: "not found" }, { status: 404 });
  const pending = await db().collection("posts").where("videoId", "==", id).where("status", "in", ["scheduled", "publishing"]).limit(1).get();
  if (!pending.empty) return NextResponse.json({ error: "cancel its scheduled posts first" }, { status: 409 });
  await deleteFile(snap.get("driveFileId")).catch(() => {});
  await ref.delete();
  return NextResponse.json({ ok: true });
}
