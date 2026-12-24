import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const b = await req.json();
  const patch: Record<string, unknown> = {};
  if (["active", "paused"].includes(b.status)) patch.status = b.status;
  if (Number.isInteger(b.dailyCap) && b.dailyCap >= 1 && b.dailyCap <= 10) patch.dailyCap = b.dailyCap;
  if (Number.isInteger(b.minGapMinutes) && b.minGapMinutes >= 15) patch.minGapMinutes = b.minGapMinutes;
  await db().collection("accounts").doc(id).update(patch);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  await db().collection("accounts").doc(id).delete();
  return NextResponse.json({ ok: true });
}
