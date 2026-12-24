import { NextRequest, NextResponse } from "next/server";
import { signState, GRAPH } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

const SCOPES = [
  "pages_show_list", "pages_read_engagement", "pages_manage_posts", "read_insights",
  "instagram_basic", "instagram_content_publish", "instagram_manage_insights", "business_management",
];

/** One Facebook login connects every Page you manage, plus the Instagram account linked to each Page. */
export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { META_APP_ID, META_REDIRECT_URI } = process.env;
  if (!META_APP_ID || !META_REDIRECT_URI) return NextResponse.json({ error: "META_APP_ID / META_REDIRECT_URI are not set" }, { status: 500 });
  const qs = new URLSearchParams({ client_id: META_APP_ID, redirect_uri: META_REDIRECT_URI, state: signState(user.uid, "meta"), scope: SCOPES.join(","), response_type: "code" });
  return NextResponse.json({ url: `https://www.facebook.com/${GRAPH}/dialog/oauth?${qs}` });
}
