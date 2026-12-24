import { NextRequest, NextResponse } from "next/server";
import { oauthClient, DRIVE_SCOPES, signState } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const url = oauthClient().generateAuthUrl({ access_type: "offline", prompt: "consent", scope: DRIVE_SCOPES, state: signState(user.uid, "drive") });
  return NextResponse.json({ url });
}
