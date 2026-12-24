import { NextRequest, NextResponse } from "next/server";
import { db, moveFile } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

/** Moves a used video back to the Library folder and clears its per-account usage marks. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const ref = db().collection("videos").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: "not found" }, { status: 404 });
  const lib = process.env.DRIVE_LIBRARY_FOLDER_ID;
  if (!lib) return NextResponse.json({ error: "library folder not configured" }, { status: 500 });

  await moveFile(snap.get("driveFileId"), lib);
  const usage = await db().collection("usage").where("videoId", "==", id).get();
  const batch = db().batch();
  usage.docs.forEach((d) => batch.delete(d.ref));
  batch.update(ref, { status: "library" });
  await batch.commit();
  return NextResponse.json({ ok: true });
}
