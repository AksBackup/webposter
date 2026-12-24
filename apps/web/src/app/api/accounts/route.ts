import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const snap = await db().collection("accounts").orderBy("createdAt").get();
  // never send token fields to the browser
  const accounts = snap.docs.map((d) => {
    const { encRefreshToken, ...safe } = d.data();
    return { id: d.id, ...safe };
  });
  return NextResponse.json({ accounts });
}
