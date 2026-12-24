import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const snap = await db().collection("rules").orderBy("createdAt", "desc").get();
  return NextResponse.json({ rules: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const b = await req.json();
  const times = Array.isArray(b.timesOfDay) ? b.timesOfDay.filter((t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) : [];
  if (!String(b.name ?? "").trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (!Array.isArray(b.accountIds) || !b.accountIds.length) return NextResponse.json({ error: "pick at least one account" }, { status: 400 });
  if (!times.length) return NextResponse.json({ error: "enter at least one time like 09:00" }, { status: 400 });
  try { new Intl.DateTimeFormat("en-CA", { timeZone: b.timezone }); } catch { return NextResponse.json({ error: "invalid timezone" }, { status: 400 }); }
  if (!["public", "unlisted", "private"].includes(b.privacy)) return NextResponse.json({ error: "invalid privacy" }, { status: 400 });
  await db().collection("rules").add({
    name: String(b.name).slice(0, 80), accountIds: b.accountIds, timesOfDay: [...new Set<string>(times)].sort(), timezone: b.timezone,
    privacy: b.privacy, caption: String(b.caption ?? "").slice(0, 5000), enabled: true, fired: [], createdAt: Date.now(),
  });
  return NextResponse.json({ ok: true });
}
