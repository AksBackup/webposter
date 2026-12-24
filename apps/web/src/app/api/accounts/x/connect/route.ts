import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db, signState, makePkce, X_SCOPES, xConfigured } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  if (!xConfigured() || !process.env.X_REDIRECT_URI) {
    return NextResponse.json({ error: "X is not set up yet. Add X_CLIENT_ID, X_CLIENT_SECRET and X_REDIRECT_URI (see CREDENTIALS.md), then restart." }, { status: 400 });
  }
  const { verifier, challenge } = makePkce();
  const state = signState(user.uid, "x");
  await db().collection("pkce").doc(createHash("sha256").update(state).digest("hex")).set({ verifier, exp: Date.now() + 10 * 60_000 });
  const qs = new URLSearchParams({
    response_type: "code", client_id: process.env.X_CLIENT_ID!, redirect_uri: process.env.X_REDIRECT_URI, scope: X_SCOPES,
    state, code_challenge: challenge, code_challenge_method: "S256",
  });
  return NextResponse.json({ url: `https://x.com/i/oauth2/authorize?${qs}` });
}
