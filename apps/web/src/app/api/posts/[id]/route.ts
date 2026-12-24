import { NextRequest, NextResponse } from "next/server";
import { db } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const ref = db().collection("posts").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("status") !== "scheduled") return NextResponse.json({ error: "only scheduled posts can be cancelled" }, { status: 409 });
  await ref.update({ status: "cancelled" });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const { id } = await params;
  const ref = db().collection("posts").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("status") !== "failed") return NextResponse.json({ error: "only failed posts can be retried" }, { status: 409 });
  await ref.update({ status: "scheduled", attempts: 0, scheduledAt: Date.now(), error: null });
  return NextResponse.json({ ok: true });
}
