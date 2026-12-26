import { NextRequest, NextResponse } from "next/server";
import { Readable } from "stream";
import { db, downloadRange, encrypt, decrypt } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export const dynamic = "force-dynamic";
const TTL_MS = 60 * 60_000;

/** Signed-in user asks for a preview link. A <video> tag cannot send the Authorization header, so the link carries a short-lived token. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const token = encrypt(JSON.stringify({ kind: "preview", id, exp: Date.now() + TTL_MS }));
  return NextResponse.json({ url: `/api/videos/${encodeURIComponent(id)}/preview?t=${encodeURIComponent(token)}` });
}

function validToken(token: string, id: string) {
  try {
    const t = JSON.parse(decrypt(token)); // AES-GCM: fails if the token was altered
    return t.kind === "preview" && t.id === id && Date.now() < t.exp;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!validToken(req.nextUrl.searchParams.get("t") ?? "", id)) return NextResponse.json({ error: "preview link expired" }, { status: 401 });
  const video = await db().collection("videos").doc(id).get();
  if (!video.exists) return NextResponse.json({ error: "not found" }, { status: 404 });

  const asked = req.headers.get("range") ?? "";
  try {
    const file = await downloadRange(video.get("driveFileId"), /^bytes=\d*-\d*$/.test(asked) ? asked : undefined);
    const headers = new Headers({ "Content-Type": video.get("mimeType") || "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" });
    if (file.contentLength) headers.set("Content-Length", file.contentLength);
    if (file.contentRange) headers.set("Content-Range", file.contentRange);
    return new Response(Readable.toWeb(file.body) as unknown as ReadableStream, { status: file.status, headers });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "could not read the video" }, { status: 502 });
  }
}
