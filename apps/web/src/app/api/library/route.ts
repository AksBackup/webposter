import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const status = req.nextUrl.searchParams.get("status") ?? "library";
  const snap = await db().collection("videos").where("status", "==", status).orderBy("createdAt", "desc").limit(200).get();
  return NextResponse.json({ videos: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}
