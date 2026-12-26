"use client";
import { useCallback, useEffect, useState } from "react";
import { api, auth } from "@/lib/firebase-client";
import { PlatformIcon, platformName } from "@/lib/platform-icons";
import VideoPreview from "./video-preview";
import { HashtagInput, HashtagBank, type BankTag } from "./hashtags";

export default function Schedule() {
  const [videos, setVideos] = useState<any[]>([]); const [accounts, setAccounts] = useState<any[]>([]); const [posts, setPosts] = useState<any[]>([]);
  const [videoId, setVideoId] = useState(""); const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState(""); const [caption, setCaption] = useState("");
  const [subreddit, setSubreddit] = useState(""); const [linkUrl, setLinkUrl] = useState("");
  const [stagger, setStagger] = useState(0);
  const [privacy, setPrivacy] = useState("public"); const [ai, setAi] = useState(false); const [when, setWhen] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [thumb, setThumb] = useState<File | null>(null); const [thumbUrl, setThumbUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [bank, setBank] = useState<BankTag[]>([]);
  // loaded on its own, so a hashtag problem never blocks scheduling
  const loadBank = useCallback(() => { api("/api/hashtags").then((r) => setBank(r.tags ?? [])).catch(() => {}); }, []);
  useEffect(() => { loadBank(); }, [loadBank]);

  useEffect(() => {
    if (!thumb) { setThumbUrl(""); return; }
    const u = URL.createObjectURL(thumb); setThumbUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [thumb]);

  function pickThumb(f?: File) {
    if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type)) return setErr("Thumbnail must be a PNG or JPG image.");
    if (f.size > 2 * 1024 * 1024) return setErr("Thumbnail must be 2 MB or smaller.");
    setErr(""); setThumb(f);
  }
  async function uploadThumb(f: File): Promise<string> {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch(`/api/thumbnails?type=${encodeURIComponent(f.type)}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: f });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `thumbnail upload failed (${res.status})`);
    return body.fileId;
  }

  const load = useCallback(async () => {
    const [v, a, p] = await Promise.all([api("/api/library?status=library"), api("/api/accounts"), api("/api/posts")]);
    setVideos(v.videos); setAccounts(a.accounts.filter((x: any) => x.status === "active")); setPosts(p.posts);
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(""); setErr("");
    setBusy(true);
    try {
      const thumbnailFileId = thumb && hasYoutube ? await uploadThumb(thumb) : undefined;
      const r = await api("/api/posts", { method: "POST", body: JSON.stringify({ videoId, accountIds: picked, title, caption, privacy, aiGenerated: ai, staggerMinutes: stagger, subreddit, linkUrl, thumbnailFileId, scheduledAt: new Date(when).getTime() }) });
      setMsg(`Scheduled ${r.created} post(s).${r.skipped.length ? ` Skipped (already posted or queued): ${r.skipped.join(", ")}.` : ""}`);
      setTitle(""); setCaption(""); setPicked([]); setThumb(null); load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  const retry = async (id: string) => { await api(`/api/posts/${id}`, { method: "PATCH" }); load(); };
  const cancel = async (id: string) => { await api(`/api/posts/${id}`, { method: "DELETE" }); load(); };
  const copyLink = async (id: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(id); } catch { setErr("Could not copy. Open the post and copy its address."); }
  };
  const hasReddit = accounts.some((a) => picked.includes(a.id) && a.platform === "reddit");
  const hasYoutube = accounts.some((a) => picked.includes(a.id) && a.platform === "youtube");
  const platforms = ["youtube", "instagram", "facebook", "x", "reddit"].filter((p) => accounts.some((a) => a.platform === p));
  const pickVideo = (id: string) => { setVideoId(id); const v = videos.find((x) => x.id === id); if (v) { setAi(v.source === "ai"); setTitle((t) => t || v.name.replace(/\.[^.]+$/, "")); } };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (<div className="wide">
    <h2>Schedule posts <span className="info" tabIndex={0} title="Pick a video and the accounts to post it to. The worker publishes at the scheduled time and holds a post back if an account has reached its daily limit." aria-label="Pick a video and the accounts to post it to. The worker publishes at the scheduled time and holds a post back if an account has reached its daily limit.">i</span></h2>
    <div className="sched">
    <form className="panel" onSubmit={submit}>
      <label>Video</label>
      <select required value={videoId} onChange={(e) => pickVideo(e.target.value)}><option value="">Choose a video</option>{videos.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
      <label>Thumbnail</label>
      <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickThumb(e.dataTransfer.files[0]); }}>
        {thumbUrl ? <img src={thumbUrl} alt="Chosen thumbnail" /> : <span className="drop-icon" aria-hidden="true">▣</span>}
        <div className="drop-text">{thumb ? thumb.name : "Upload thumbnail image or drag & drop"}<small>PNG or JPG (16:9), up to 2 MB. Used on YouTube only.</small></div>
        {thumb && <button type="button" className="btn" onClick={() => setThumb(null)}>Remove</button>}
        <label className="btn">⇧ Upload<input type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { pickThumb(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      <label>Post to</label>
      {accounts.length === 0 && <p className="sub">Connect an account first.</p>}
      <div className="account-cols">
        {platforms.map((p) => (
          <div className="checks" key={p}>
            <div className="col-head"><PlatformIcon platform={p} />{platformName(p)}</div>
            {accounts.filter((a) => a.platform === p).map((a) => (<label key={a.id}><input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />{a.displayName} ({a.platform})</label>))}
          </div>
        ))}
      </div>
      {hasReddit && (<div className="panel" style={{ background: "#fafbfc" }}>
        <label style={{ marginTop: 0 }}>Subreddit (for the Reddit account)</label><input placeholder="e.g. videos" value={subreddit} onChange={(e) => setSubreddit(e.target.value)} />
        <label>Link to share (optional)</label><input placeholder="Blank: uses the YouTube link of this video if posted, else a text post" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
        <p className="sub" style={{ margin: "8px 0 0" }}>Reddit posts are link or text posts. Read the subreddit's rules on self-promotion first.</p>
      </div>)}
      <label>Title</label><HashtagInput required maxLength={100} value={title} onChange={setTitle} bank={bank} />
      <label>Caption</label><HashtagInput multiline value={caption} onChange={setCaption} bank={bank} />
      <HashtagBank bank={bank} text={`${title} ${caption}`} onUse={(tag) => setCaption((c) => `${c}${c && !/\s$/.test(c) ? " " : ""}#${tag} `)} onChanged={loadBank} />
      <div className="row">
        <div><label>Visibility</label><select value={privacy} onChange={(e) => setPrivacy(e.target.value)}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></div>
        <div><label>Publish at</label><input required type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <div><label>Spread across accounts (max minutes apart)</label><input type="number" min={0} max={240} value={stagger} onChange={(e) => setStagger(+e.target.value)} /></div>
      </div>
      <div className="checks"><label><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />This video is AI-generated (adds the platform's AI-content label)</label></div>
      {err && <p className="msg err">{err}</p>}{msg && <p className="msg ok">{msg}</p>}
      <button className="btn primary" disabled={busy || !videoId || picked.length === 0}>{busy ? "Scheduling..." : "Schedule"}</button>
    </form>
    <VideoPreview video={videos.find((v) => v.id === videoId)} />
    </div>

    <h2 style={{ fontSize: 18 }}>Queue and history</h2>
    {posts.length === 0 ? <div className="empty">Nothing scheduled yet.</div> : (
      <table><thead><tr><th>Title</th><th>Platform</th><th>When</th><th>Status</th><th>Link</th><th></th></tr></thead><tbody>
        {posts.map((p) => (<tr key={p.id}><td>{p.title}</td><td>{p.platform}</td><td>{new Date(p.publishedAt ?? p.scheduledAt).toLocaleString()}</td>
          <td><span className={`tag ${p.status}`}>{p.status}</span>{p.error && <div className="sub" style={{ margin: 0 }}>{p.error}</div>}{p.thumbnailError && <div className="sub" style={{ margin: 0 }}>Thumbnail not set: {p.thumbnailError}</div>}</td>
          <td>{p.url ? (<span className="row">
            <a className="post-link" href={p.url} target="_blank" rel="noopener noreferrer">View post ↗</a>
            <button type="button" className="btn" onClick={() => copyLink(p.id, p.url)}>{copied === p.id ? "Copied" : "Copy"}</button>
          </span>) : "—"}</td>
          <td>{p.status === "scheduled" && <button className="btn" onClick={() => cancel(p.id)}>Cancel</button>}{p.status === "failed" && <button className="btn" onClick={() => retry(p.id)}>Retry</button>}</td></tr>))}
      </tbody></table>)}
  </div>);
}
