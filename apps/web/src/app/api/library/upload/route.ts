import { NextRequest, NextResponse } from "next/server";
import { Readable } from "stream";
import { db, driveMode, uploadFile } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

/** Raw-body upload: the browser sends the file as the request body, and it is streamed straight into Drive (never held in memory). */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const name = (req.nextUrl.searchParams.get("name") ?? "").replace(/[\\/]/g, "_").slice(0, 200);
  const type = req.nextUrl.searchParams.get("type") ?? "";
  const folder = process.env.DRIVE_LIBRARY_FOLDER_ID;
  if (!name || !type.startsWith("video/")) return NextResponse.json({ error: "only video files can be uploaded" }, { status: 400 });
  if (!folder || !req.body) return NextResponse.json({ error: "library folder is not configured" }, { status: 500 });
  if ((await driveMode()) !== "owner") return NextResponse.json({ error: "connect Google Drive first (Library page)" }, { status: 400 });

  try {
    const file = await uploadFile(folder, name, type, Readable.fromWeb(req.body as any));
    await db().collection("videos").add({
      driveFileId: file.id, name: file.name, mimeType: file.mimeType ?? type, sizeBytes: Number(file.size ?? 0),
      status: "library", source: "drive", usageCount: 0, createdAt: Date.now(),
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "upload failed" }, { status: 502 });
  }
}
