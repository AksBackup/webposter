import { NextRequest, NextResponse } from "next/server";
import { verifyState, GRAPH } from "@sp/core";
import { upsertAccount } from "@/lib/accounts";

const g = `https://graph.facebook.com/${GRAPH}`;
const getJson = async (url: string) => { const r = await fetch(url); const b: any = await r.json(); if (!r.ok || b.error) throw new Error(b.error?.message ?? "meta error"); return b; };

export async function GET(req: NextRequest) {
  const base = process.env.APP_URL || req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = verifyState(req.nextUrl.searchParams.get("state") ?? "");
  if (!code || !state) return NextResponse.redirect(`${base}/accounts?error=bad_state`);
  const { META_APP_ID: id, META_APP_SECRET: secret, META_REDIRECT_URI: redirect } = process.env;
  try {
    const short = await getJson(`${g}/oauth/access_token?${new URLSearchParams({ client_id: id!, client_secret: secret!, redirect_uri: redirect!, code })}`);
    // Long-lived user token -> the Page tokens derived from it do not expire.
    const long = await getJson(`${g}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: id!, client_secret: secret!, fb_exchange_token: short.access_token })}`);
    const pages = await getJson(`${g}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,instagram_business_account{id,username}", limit: "100", access_token: long.access_token })}`);

    let n = 0;
    for (const p of pages.data ?? []) {
      await upsertAccount("facebook", p.id, p.name, p.access_token, state.uid); n++;
      const ig = p.instagram_business_account;
      if (ig?.id) { await upsertAccount("instagram", ig.id, `@${ig.username ?? ig.id}`, p.access_token, state.uid); n++; }
    }
    return NextResponse.redirect(`${base}/accounts?${n ? "connected=1" : "error=no_pages_found"}`);
  } catch {
    return NextResponse.redirect(`${base}/accounts?error=oauth_failed`);
  }
}
