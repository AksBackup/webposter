import { NextRequest, NextResponse } from "next/server";
import { oauthClient, YOUTUBE_SCOPES, signState } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

/** Returns the Google consent URL. Call it once per YouTube channel you want to connect. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const url = oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent select_account",   // select_account lets you pick a different channel each time
    scope: YOUTUBE_SCOPES,
    state: signState(user.uid, "youtube"),
  });
  return NextResponse.json({ url });
}
