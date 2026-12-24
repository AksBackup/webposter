import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { db, oauthClient, verifyState, encrypt, resetDriveCache } from "@sp/core";
import { upsertAccount } from "@/lib/accounts";

/** One Google redirect URI serves both "Connect YouTube" and "Connect Google Drive"; state.kind says which. */
export async function GET(req: NextRequest) {
  const base = process.env.APP_URL || req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = verifyState(req.nextUrl.searchParams.get("state") ?? "");
  const back = state?.kind === "drive" ? "/library" : "/accounts";
  if (!code || !state) return NextResponse.redirect(`${base}${back}?error=bad_state`);

  try {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) return NextResponse.redirect(`${base}${back}?error=no_refresh_token`);
    client.setCredentials(tokens);

    if (state.kind === "drive") {
      await db().collection("settings").doc("drive").set({ encRefreshToken: encrypt(tokens.refresh_token), connectedBy: state.uid, at: Date.now() });
      resetDriveCache();
      return NextResponse.redirect(`${base}/library?drive=connected`);
    }

    const me = await google.youtube({ version: "v3", auth: client }).channels.list({ part: ["snippet"], mine: true });
    const ch = me.data.items?.[0];
    if (!ch?.id) return NextResponse.redirect(`${base}/accounts?error=no_channel`);
    await upsertAccount("youtube", ch.id, ch.snippet?.title ?? "YouTube channel", tokens.refresh_token, state.uid);
    return NextResponse.redirect(`${base}/accounts?connected=1`);
  } catch {
    return NextResponse.redirect(`${base}${back}?error=oauth_failed`);
  }
}
