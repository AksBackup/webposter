import { NextRequest, NextResponse } from "next/server";
import { verifyState } from "@sp/core";
import { upsertAccount } from "@/lib/accounts";

const UA = process.env.REDDIT_USER_AGENT ?? "web:social-poster:1.0 (by /u/your_username)";

export async function GET(req: NextRequest) {
  const base = process.env.APP_URL || req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = verifyState(req.nextUrl.searchParams.get("state") ?? "");
  if (!code || !state) return NextResponse.redirect(`${base}/accounts?error=bad_state`);
  try {
    const basic = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
    const tr = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: process.env.REDDIT_REDIRECT_URI! }),
    });
    const t: any = await tr.json();
    if (!t.refresh_token) return NextResponse.redirect(`${base}/accounts?error=no_refresh_token`);
    const mr = await fetch("https://oauth.reddit.com/api/v1/me", { headers: { Authorization: `Bearer ${t.access_token}`, "User-Agent": UA } });
    const me: any = await mr.json();
    if (!me.name) return NextResponse.redirect(`${base}/accounts?error=oauth_failed`);
    await upsertAccount("reddit", me.name, `u/${me.name}`, t.refresh_token, state.uid);
    return NextResponse.redirect(`${base}/accounts?connected=1`);
  } catch {
    return NextResponse.redirect(`${base}/accounts?error=oauth_failed`);
  }
}
