"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

export default function Schedule() {
  const [videos, setVideos] = useState<any[]>([]); const [accounts, setAccounts] = useState<any[]>([]); const [posts, setPosts] = useState<any[]>([]);
  const [videoId, setVideoId] = useState(""); const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState(""); const [caption, setCaption] = useState("");
  const [subreddit, setSubreddit] = useState(""); const [linkUrl, setLinkUrl] = useState("");
  const [stagger, setStagger] = useState(0);
  const [privacy, setPrivacy] = useState("public"); const [ai, setAi] = useState(false); const [when, setWhen] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [v, a, p] = await Promise.all([api("/api/library?status=library"), api("/api/accounts"), api("/api/posts")]);
    setVideos(v.videos); setAccounts(a.accounts.filter((x: any) => x.status === "active")); setPosts(p.posts);
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(""); setErr("");
    try {
      const r = await api("/api/posts", { method: "POST", body: JSON.stringify({ videoId, accountIds: picked, title, caption, privacy, aiGenerated: ai, staggerMinutes: stagger, subreddit, linkUrl, scheduledAt: new Date(when).getTime() }) });
      setMsg(`Scheduled ${r.created} post(s).${r.skipped.length ? ` Skipped (already posted or queued): ${r.skipped.join(", ")}.` : ""}`);
      setTitle(""); setCaption(""); setPicked([]); load();
    } catch (e: any) { setErr(e.message); }
  }
  const retry = async (id: string) => { await api(`/api/posts/${id}`, { method: "PATCH" }); load(); };
  const cancel = async (id: string) => { await api(`/api/posts/${id}`, { method: "DELETE" }); load(); };
  const hasReddit = accounts.some((a) => picked.includes(a.id) && a.platform === "reddit");
  const pickVideo = (id: string) => { setVideoId(id); const v = videos.find((x) => x.id === id); if (v) { setAi(v.source === "ai"); setTitle((t) => t || v.name.replace(/\.[^.]+$/, "")); } };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (<>
    <h2>Schedule posts</h2>
    <p className="sub">Pick a video and the accounts to post it to. The worker publishes at the scheduled time and holds a post back if an account has reached its daily limit.</p>
    <form className="panel" onSubmit={submit}>
      <label>Video</label>
      <select required value={videoId} onChange={(e) => pickVideo(e.target.value)}><option value="">Choose a video</option>{videos.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
      <label>Post to</label>
      <div className="checks">{accounts.length === 0 && <span className="sub">Connect an account first.</span>}
        {accounts.map((a) => (<label key={a.id}><input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />{a.displayName} ({a.platform})</label>))}</div>
      {hasReddit && (<div className="panel" style={{ background: "#fafbfc" }}>
        <label style={{ marginTop: 0 }}>Subreddit (for the Reddit account)</label><input placeholder="e.g. videos" value={subreddit} onChange={(e) => setSubreddit(e.target.value)} />
        <label>Link to share (optional)</label><input placeholder="Blank: uses the YouTube link of this video if posted, else a text post" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
        <p className="sub" style={{ margin: "8px 0 0" }}>Reddit posts are link or text posts. Read the subreddit's rules on self-promotion first.</p>
      </div>)}
      <label>Title</label><input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label>Caption</label><textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} />
      <div className="row">
        <div><label>Visibility</label><select value={privacy} onChange={(e) => setPrivacy(e.target.value)}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></div>
        <div><label>Publish at</label><input required type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <div><label>Spread across accounts (max minutes apart)</label><input type="number" min={0} max={240} value={stagger} onChange={(e) => setStagger(+e.target.value)} /></div>
      </div>
      <div className="checks"><label><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />This video is AI-generated (adds the platform's AI-content label)</label></div>
      {err && <p className="msg err">{err}</p>}{msg && <p className="msg ok">{msg}</p>}
      <button className="btn primary" disabled={!videoId || picked.length === 0}>Schedule</button>
    </form>

    <h2 style={{ fontSize: 18 }}>Queue and history</h2>
    {posts.length === 0 ? <div className="empty">Nothing scheduled yet.</div> : (
      <table><thead><tr><th>Title</th><th>Platform</th><th>When</th><th>Status</th><th></th></tr></thead><tbody>
        {posts.map((p) => (<tr key={p.id}><td>{p.title}</td><td>{p.platform}</td><td>{new Date(p.publishedAt ?? p.scheduledAt).toLocaleString()}</td>
          <td><span className={`tag ${p.status}`}>{p.status}</span>{p.error && <div className="sub" style={{ margin: 0 }}>{p.error}</div>}</td>
          <td>{p.status === "scheduled" && <button className="btn" onClick={() => cancel(p.id)}>Cancel</button>}{p.status === "failed" && <button className="btn" onClick={() => retry(p.id)}>Retry</button>}</td></tr>))}
      </tbody></table>)}
  </>);
}
