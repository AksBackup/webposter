import { NextRequest, NextResponse } from "next/server";
import { Readable } from "stream";
import { db, driveMode, uploadFile } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

const MAX_BYTES = 2 * 1024 * 1024; // YouTube's thumbnail limit

/** Raw-body upload of a PNG or JPG thumbnail. Stored in the Drive Library folder (library sync only picks up videos). */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const type = req.nextUrl.searchParams.get("type") ?? "";
  const folder = process.env.DRIVE_LIBRARY_FOLDER_ID;
  if (!["image/png", "image/jpeg"].includes(type)) return NextResponse.json({ error: "thumbnail must be a PNG or JPG image" }, { status: 400 });
  if (!folder) return NextResponse.json({ error: "library folder is not configured" }, { status: 500 });
  if ((await driveMode()) !== "owner") return NextResponse.json({ error: "connect Google Drive first (Library page)" }, { status: 400 });

  const bytes = Buffer.from(await req.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) return NextResponse.json({ error: "thumbnail must be 2 MB or smaller" }, { status: 400 });

  try {
    const name = `thumbnail-${Date.now()}.${type === "image/png" ? "png" : "jpg"}`;
    const file = await uploadFile(folder, name, type, Readable.from(bytes));
    await db().collection("thumbnails").doc(file.id!).set({ mimeType: type, createdAt: Date.now(), createdBy: user.uid });
    return NextResponse.json({ fileId: file.id });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "upload failed" }, { status: 502 });
  }
}
