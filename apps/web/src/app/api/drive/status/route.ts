import { NextRequest, NextResponse } from "next/server";
import { driveMode } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  return NextResponse.json({ mode: await driveMode() });
}
