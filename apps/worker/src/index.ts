import { Readable } from "stream";
import dotenv from "dotenv";

// Local runs: read the repo-root .env (or one in this folder). On Render the variables come from the environment group, and dotenv never overrides them.
for (const path of ["../../.env", ".env"]) dotenv.config({ path });

import {
  db, publishers, aiProviders, canPostNow, downloadStream, moveFile, uploadFile,
  type Account, type Post, type Video, type Rule,
} from "@sp/core";

const TICK_MS = 30_000;
const METRICS_EVERY_MS = 6 * 3600_000;
const MAX_ATTEMPTS = 3;
const AI_JOB_TIMEOUT_MS = 40 * 60_000;

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

/** Atomically move a due post from "scheduled" to "publishing" so two workers never publish the same post. */
async function claim(id: string): Promise<Post | null> {
  const ref = db().collection("posts").doc(id);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists || s.get("status") !== "scheduled") return null;
    const attempts = (s.get("attempts") ?? 0) + 1;
    tx.update(ref, { status: "publishing", attempts });
    return { id, ...(s.data() as Omit<Post, "id">), status: "publishing", attempts } as Post;
  });
}

async function runPost(post: Post) {
  const ref = db().collection("posts").doc(post.id);
  try {
    const [accSnap, vidSnap] = await Promise.all([
      db().collection("accounts").doc(post.accountId).get(),
      db().collection("videos").doc(post.videoId).get(),
    ]);
    if (!accSnap.exists || !vidSnap.exists) throw new Error("account or video no longer exists");
    const account = { id: accSnap.id, ...accSnap.data() } as Account;
    const video = { id: vidSnap.id, ...vidSnap.data() } as Video;
    const publisher = publishers[account.platform];
    const needsVideo = publisher.needsVideo !== false;

    if (account.status !== "active") throw new Error(`account is ${account.status}`);

    // 1) Platform rules: daily cap, spacing, quota budget. If blocked, push the post back instead of failing it.
    const gate = await canPostNow(account);
    if (!gate.ok) {
      log(`defer ${post.id}: ${gate.reason}`);
      await ref.update({ status: "scheduled", scheduledAt: gate.retryAt, attempts: post.attempts - 1, error: `deferred: ${gate.reason}` });
      return;
    }

    // 2) Never post the same video to the same account twice unless it was explicitly reused.
    const usageRef = db().collection("usage").doc(`${video.id}_${account.id}`);
    if ((await usageRef.get()).exists) throw new Error("this video was already posted to this account (use Reuse to allow again)");

    // 3) Publish. Reddit links to an existing YouTube upload of the same video when no link is given.
    let siblingUrl: string | undefined;
    if (!needsVideo) {
      const yt = await db().collection("posts").where("videoId", "==", video.id).where("status", "==", "published").get();
      const hit = yt.docs.find((d) => d.get("platform") === "youtube");
      if (hit) siblingUrl = `https://youtu.be/${hit.get("platformPostId")}`;
    }
    const stream = needsVideo ? await downloadStream(video.driveFileId) : undefined;
    let thumbnail: { body: Readable; mimeType: string } | undefined;
    let thumbError: string | undefined;
    if (post.thumbnailFileId) {
      try {
        const t = await db().collection("thumbnails").doc(post.thumbnailFileId).get();
        thumbnail = { body: await downloadStream(post.thumbnailFileId), mimeType: t.get("mimeType") ?? "image/jpeg" };
      } catch (e: any) {
        thumbError = `could not read the thumbnail: ${e.message}`;     // publish the video anyway
      }
    }
    const { platformPostId, thumbnailError = thumbError } = await publisher.publish({
      account, post, video: stream, mimeType: video.mimeType, videoSize: video.sizeBytes, siblingUrl, thumbnail,
    });

    const now = Date.now();
    await ref.update({ status: "published", platformPostId, publishedAt: now, error: null });
    await usageRef.set({ videoId: video.id, accountId: account.id, postId: post.id, at: now });
    if (thumbnailError) {
      log(`thumbnail not set for ${post.id}: ${thumbnailError}`);
      await ref.update({ thumbnailError });
    }

    // 4) Uploading publishers consume the video: mark it used and move it to the Used folder.
    if (needsVideo) {
      await db().collection("videos").doc(video.id).update({ status: "used", usageCount: (video.usageCount ?? 0) + 1, lastUsedAt: now });
      const usedFolder = process.env.DRIVE_USED_FOLDER_ID;
      if (usedFolder) await moveFile(video.driveFileId, usedFolder).catch((e) => log("move failed (non fatal)", e.message));
    }
    log(`published ${post.id} -> ${account.platform} ${platformPostId}`);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    const giveUp = post.attempts >= MAX_ATTEMPTS;
    log(`failed ${post.id} (attempt ${post.attempts}): ${msg}`);
    await ref.update(giveUp
      ? { status: "failed", error: msg }
      : { status: "scheduled", scheduledAt: Date.now() + post.attempts * 10 * 60_000, error: `retrying: ${msg}` });
    if (/invalid_grant|unauthorized_client/i.test(msg)) {
      await db().collection("accounts").doc(post.accountId).update({ status: "needs_reauth" });
    }
  }
}

async function publishDue() {
  const due = await db().collection("posts")
    .where("status", "==", "scheduled").where("scheduledAt", "<=", Date.now())
    .orderBy("scheduledAt").limit(5).get();
  for (const d of due.docs) {
    const post = await claim(d.id);
    if (post) await runPost(post);
  }
}

/** Polls running AI generation jobs, and files finished videos into the Drive Library folder. */
async function pollAiJobs() {
  const jobs = await db().collection("aiJobs").where("status", "==", "running").limit(5).get();
  for (const j of jobs.docs) {
    const job = j.data();
    const fail = (error: string) => j.ref.update({ status: "failed", error });
    try {
      if (Date.now() - job.createdAt > AI_JOB_TIMEOUT_MS) { await fail("timed out"); continue; }
      const provider = aiProviders.find((p) => p.id === job.provider);
      if (!provider) { await fail("unknown provider"); continue; }
      const r = await provider.poll(job.jobId);
      if (!r.done) continue;
      if (r.error || !r.videoUrl) { await fail(r.error ?? "no video returned"); continue; }

      const res = await fetch(r.videoUrl, { headers: r.headers });
      if (!res.ok || !res.body) { await fail(`download failed (${res.status})`); continue; }
      const folder = process.env.DRIVE_LIBRARY_FOLDER_ID;
      if (!folder) { await fail("DRIVE_LIBRARY_FOLDER_ID not set"); continue; }
      const slug = String(job.prompt).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") || "video";
      const file = await uploadFile(folder, `ai-${slug}-${Date.now()}.mp4`, "video/mp4", Readable.fromWeb(res.body as any));
      const v = await db().collection("videos").add({
        driveFileId: file.id, name: file.name, mimeType: file.mimeType ?? "video/mp4", sizeBytes: Number(file.size ?? 0),
        status: "library", source: "ai", usageCount: 0, createdAt: Date.now(),
      });
      await j.ref.update({ status: "done", videoId: v.id });
      log(`AI video ready: ${file.name}`);
    } catch (e: any) {
      await fail(String(e?.message ?? e));
    }
  }
}


/** Current date and time in a timezone, as "YYYY-MM-DD" and "HH:mm". */
function localNow(tz: string, at = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const mins = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** Auto-queue: at each slot, pick the oldest unused library video and queue it to the rule's accounts. */
async function runRules() {
  const snap = await db().collection("rules").where("enabled", "==", true).get();
  for (const d of snap.docs) {
    const rule = { id: d.id, ...d.data() } as Rule;
    let now: { date: string; time: string };
    try { now = localNow(rule.timezone); } catch { await d.ref.update({ lastError: `invalid timezone: ${rule.timezone}` }); continue; }
    const fired = rule.fired ?? [];
    const due = (rule.timesOfDay ?? []).filter((t) => mins(now.time) >= mins(t) && !fired.includes(`${now.date}_${t}`));
    for (const slot of due) {
      const key = `${now.date}_${slot}`;
      const late = mins(now.time) - mins(slot) > 60;     // worker was down: skip stale slots instead of bursting
      let lastError: string | null = null;
      if (!late) lastError = await fireRule(rule);
      fired.push(key);
      await d.ref.update({ fired: fired.slice(-30), lastRunAt: Date.now(), lastError: late ? "missed slot (worker was offline)" : lastError });
    }
  }
}

async function fireRule(rule: Rule): Promise<string | null> {
  const accounts: Account[] = [];
  for (const id of rule.accountIds ?? []) {
    const s = await db().collection("accounts").doc(id).get();
    if (s.exists && s.get("status") === "active" && s.get("platform") !== "reddit") accounts.push({ id: s.id, ...s.data() } as Account);
  }
  if (!accounts.length) return "no active accounts in this rule";

  const vids = await db().collection("videos").where("status", "==", "library").orderBy("createdAt", "asc").limit(50).get();
  for (const v of vids.docs) {
    const targets: Account[] = [];
    for (const a of accounts) {
      const used = await db().collection("usage").doc(`${v.id}_${a.id}`).get();
      const queued = await db().collection("posts").where("videoId", "==", v.id).where("accountId", "==", a.id).where("status", "in", ["scheduled", "publishing"]).limit(1).get();
      if (!used.exists && queued.empty) targets.push(a);
    }
    if (!targets.length) continue;
    const name = String(v.get("name")).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 100);
    let offset = 0;
    for (const a of targets) {
      await db().collection("posts").add({
        videoId: v.id, accountId: a.id, platform: a.platform, title: name || "New video", caption: rule.caption ?? "",
        privacy: rule.privacy, aiGenerated: v.get("source") === "ai",
        scheduledAt: Date.now() + offset, status: "scheduled", attempts: 0, createdBy: `rule:${rule.id}`, createdAt: Date.now(),
      });
      offset += (3 + Math.floor(Math.random() * 18)) * 60_000;     // stagger accounts by 3-20 minutes
    }
    log(`rule "${rule.name}": queued ${v.get("name")} to ${targets.length} account(s)`);
    return null;
  }
  return "no unused video left in the library for these accounts";
}

/** Pull views/likes/comments for published posts every few hours. */
async function refreshMetrics() {
  const cutoff = Date.now() - METRICS_EVERY_MS;
  const snap = await db().collection("posts").where("status", "==", "published").get();
  const byAccount = new Map<string, Post[]>();
  for (const d of snap.docs) {
    const p = { id: d.id, ...(d.data() as Omit<Post, "id">) } as Post;
    if ((p.metricsAt ?? 0) > cutoff || !p.platformPostId) continue;
    byAccount.set(p.accountId, [...(byAccount.get(p.accountId) ?? []), p]);
  }
  for (const [accountId, posts] of byAccount) {
    const accSnap = await db().collection("accounts").doc(accountId).get();
    if (!accSnap.exists) continue;
    const account = { id: accSnap.id, ...accSnap.data() } as Account;
    const pub = publishers[account.platform];
    if (!pub.fetchMetrics) continue;
    try {
      const m = await pub.fetchMetrics(account, posts.map((p) => p.platformPostId!));
      const now = Date.now();
      for (const p of posts) {
        const x = m[p.platformPostId!];
        if (!x) continue;
        await db().collection("posts").doc(p.id).update({ metrics: x, metricsAt: now });
        await db().collection("posts").doc(p.id).collection("snapshots").add({ ...x, at: now });
      }
    } catch (e: any) {
      log(`metrics failed for ${accountId}: ${e.message}`);
    }
  }
}

async function main() {
  log("worker started");
  let lastMetrics = 0;
  for (;;) {
    try {
      await db().collection("settings").doc("worker").set({ at: Date.now() });
      await publishDue();
      await runRules();
      await pollAiJobs();
      if (Date.now() - lastMetrics > METRICS_EVERY_MS) { await refreshMetrics(); lastMetrics = Date.now(); }
    } catch (e: any) {
      log("tick error", e.message);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
