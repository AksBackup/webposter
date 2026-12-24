import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db, verifyState, xToken } from "@sp/core";
import { upsertAccount } from "@/lib/accounts";

export async function GET(req: NextRequest) {
  const base = process.env.APP_URL || req.nextUrl.origin;
  const rawState = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code");
  const state = verifyState(rawState);
  if (!code || !state) return NextResponse.redirect(`${base}/accounts?error=bad_state`);
  try {
    const ref = db().collection("pkce").doc(createHash("sha256").update(rawState).digest("hex"));
    const snap = await ref.get();
    await ref.delete();
    if (!snap.exists || snap.get("exp") < Date.now()) return NextResponse.redirect(`${base}/accounts?error=bad_state`);

    const t = await xToken({ grant_type: "authorization_code", code, redirect_uri: process.env.X_REDIRECT_URI!, code_verifier: snap.get("verifier") });
    if (!t.refresh_token) return NextResponse.redirect(`${base}/accounts?error=no_refresh_token`);
    const me = await (await fetch("https://api.x.com/2/users/me", { headers: { Authorization: `Bearer ${t.access_token}` } })).json() as any;
    if (!me.data?.id) return NextResponse.redirect(`${base}/accounts?error=oauth_failed`);
    await upsertAccount("x", me.data.id, `@${me.data.username}`, t.refresh_token, state.uid);
    return NextResponse.redirect(`${base}/accounts?connected=1`);
  } catch {
    return NextResponse.redirect(`${base}/accounts?error=oauth_failed`);
  }
}
