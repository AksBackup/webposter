import { NextRequest, NextResponse } from "next/server";
import { db, listVideos } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

/** Mirrors the two Drive folders into Firestore: new files appear in the library, removed files are dropped. */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const lib = process.env.DRIVE_LIBRARY_FOLDER_ID, used = process.env.DRIVE_USED_FOLDER_ID;
  if (!lib || !used) return NextResponse.json({ error: "Drive folder ids are not configured" }, { status: 500 });

  const [libFiles, usedFiles] = await Promise.all([listVideos(lib), listVideos(used)]);
  const col = db().collection("videos");
  const existing = await col.get();
  const byDrive = new Map(existing.docs.map((d) => [d.get("driveFileId") as string, d]));
  const seen = new Set<string>();
  let added = 0;

  const upsert = async (files: typeof libFiles, status: "library" | "used") => {
    for (const f of files) {
      seen.add(f.id!);
      const doc = byDrive.get(f.id!);
      if (doc) {
        if (doc.get("status") !== status && doc.get("status") !== "archived") await doc.ref.update({ status });
      } else {
        added++;
        await col.add({
          driveFileId: f.id, name: f.name, mimeType: f.mimeType, sizeBytes: Number(f.size ?? 0),
          status, source: "drive", usageCount: 0, createdAt: Date.now(),
        });
      }
    }
  };
  await upsert(libFiles, "library");
  await upsert(usedFiles, "used");

  let removed = 0;
  for (const [driveId, doc] of byDrive) if (!seen.has(driveId)) { await doc.ref.delete(); removed++; }
  return NextResponse.json({ added, removed });
}
