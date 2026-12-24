import { NextRequest, NextResponse } from "next/server";
import { signState } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { REDDIT_CLIENT_ID, REDDIT_REDIRECT_URI } = process.env;
  if (!REDDIT_CLIENT_ID || !REDDIT_REDIRECT_URI) return NextResponse.json({ error: "REDDIT_CLIENT_ID / REDDIT_REDIRECT_URI are not set" }, { status: 500 });
  const qs = new URLSearchParams({
    client_id: REDDIT_CLIENT_ID, response_type: "code", state: signState(user.uid, "reddit"),
    redirect_uri: REDDIT_REDIRECT_URI, duration: "permanent", scope: "identity submit read",
  });
  return NextResponse.json({ url: `https://www.reddit.com/api/v1/authorize?${qs}` });
}
