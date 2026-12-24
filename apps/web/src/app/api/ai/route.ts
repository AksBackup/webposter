import { NextRequest, NextResponse } from "next/server";
import { db, aiProviders } from "@sp/core";
import { requireUser, isErr } from "@/lib/server-auth";

export async function GET(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const jobs = await db().collection("aiJobs").orderBy("createdAt", "desc").limit(20).get();
  return NextResponse.json({
    providers: aiProviders.map((p) => ({ id: p.id, label: p.label, enabled: p.enabled() })),
    jobs: jobs.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

/** Starts a generation job. The worker polls it and files the finished video into the Drive Library folder. */
export async function POST(req: NextRequest) {
  const user = await requireUser(req); if (isErr(user)) return user;
  const b = await req.json();
  const provider = aiProviders.find((p) => p.id === b.provider);
  if (!provider || !provider.enabled()) return NextResponse.json({ error: "this provider is not enabled" }, { status: 400 });
  const prompt = String(b.prompt ?? "").trim();
  if (prompt.length < 10) return NextResponse.json({ error: "write a longer prompt (at least 10 characters)" }, { status: 400 });
  const aspect = b.aspect === "16:9" ? "16:9" : "9:16";
  try {
    const { jobId } = await provider.start(prompt, { aspect });
    await db().collection("aiJobs").add({ provider: provider.id, jobId, prompt, aspect, status: "running", createdAt: Date.now(), createdBy: user.uid });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
