import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const s = await db().collection("settings").doc("worker").get();
  return NextResponse.json({ workerAt: s.exists ? s.get("at") : 0, now: Date.now() });
}
