"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";
import VideoPreview from "../schedule/video-preview";

export default function Library() {
  const [tab, setTab] = useState<"library" | "used">("library");
  const [videos, setVideos] = useState<any[]>([]);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(""); const [progress, setProgress] = useState("");
  const [selected, setSelected] = useState("");

  const load = useCallback(async () => {
    try { setVideos((await api(`/api/library?status=${tab}`)).videos); } catch (e: any) { setMsg(e.message); }
  }, [tab]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api("/api/drive/status").then((r) => setMode(r.mode)).catch(() => {}); const q = new URLSearchParams(location.search); if (q.get("drive")) setMsg("Google Drive connected."); if (q.get("error")) setMsg(`Drive connection failed: ${q.get("error")}`); }, []);
  async function connectDrive() { const { url } = await api("/api/drive/connect"); location.href = url; }

  async function sync() {
    setBusy(true); setMsg("");
    try { const r = await api("/api/library/sync", { method: "POST" }); setMsg(`Synced: ${r.added} added, ${r.removed} removed.`); await load(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setMsg("");
    for (const f of Array.from(files)) {
      try {
        const token = await (await import("@/lib/firebase-client")).auth.currentUser?.getIdToken();
        await new Promise<void>((resolve, reject) => {
          const x = new XMLHttpRequest();
          x.open("POST", `/api/library/upload?name=${encodeURIComponent(f.name)}&type=${encodeURIComponent(f.type)}`);
          x.setRequestHeader("Authorization", `Bearer ${token}`);
          x.upload.onprogress = (e) => e.lengthComputable && setProgress(`Uploading ${f.name}: ${Math.round((e.loaded / e.total) * 100)}%`);
          x.onload = () => (x.status < 300 ? resolve() : reject(new Error(JSON.parse(x.responseText || "{}").error ?? `upload failed (${x.status})`)));
          x.onerror = () => reject(new Error("network error during upload"));
          x.send(f);
        });
      } catch (e: any) { setMsg(e.message); break; }
    }
    setProgress(""); load();
  }
  async function reuse(id: string) { await api(`/api/videos/${id}/reuse`, { method: "POST" }); load(); }
  async function remove(id: string) {
    if (!confirm("Delete this video from Google Drive and the app? This cannot be undone.")) return;
    try { await api(`/api/videos/${id}`, { method: "DELETE" }); load(); } catch (e: any) { setMsg(e.message); }
  }

  return (<div className="wide">
    <h2>Video library</h2>
    <p className="sub">Videos live in your Google Drive Library folder. After a video is posted it moves to the Used folder, and you can move it back when you want to reuse it.</p>
    <div className="row" style={{ marginBottom: 16 }}>
      <button className={`btn ${tab === "library" ? "primary" : ""}`} onClick={() => setTab("library")}>Ready to post</button>
      <button className={`btn ${tab === "used" ? "primary" : ""}`} onClick={() => setTab("used")}>Used</button>
      {mode === "owner" && <label className="btn" style={{ margin: 0, color: "var(--ink)" }}>Upload videos<input type="file" accept="video/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} /></label>}
      <button className="btn" onClick={sync} disabled={busy}>{busy ? "Syncing..." : "Sync from Drive"}</button>
    </div>
    {mode === "service" && <div className="panel"><strong>Connect Google Drive</strong><p className="sub" style={{ margin: "4px 0 10px" }}>Connect once so the app can read, move and upload videos as you. No folder sharing needed, and AI-generated videos can be saved here.</p><button className="btn primary" onClick={connectDrive}>Connect Google Drive</button></div>}
    {progress && <p className="msg">{progress}</p>}
    {msg && <p className="msg">{msg}</p>}
    {videos.length === 0 ? <div className="empty">{tab === "library" ? "No videos yet. Add files to the Drive Library folder, then choose Sync from Drive." : "Nothing has been posted yet."}</div> : (
      <div className="sched library">
      <table><thead><tr><th>Name</th><th>Size</th><th>Times used</th><th></th></tr></thead><tbody>
        {videos.map((v) => (<tr key={v.id} className={selected === v.id ? "picked" : ""}>
          <td className="video-name">{v.name}</td><td>{(v.sizeBytes / 1048576).toFixed(1)} MB</td><td>{v.usageCount}</td>
          <td className="row" style={{ justifyContent: "flex-end" }}>
            <button className={`btn ${selected === v.id ? "primary" : ""}`} onClick={() => setSelected(v.id)}>Preview</button>
            {tab === "used" && <button className="btn" onClick={() => reuse(v.id)}>Move back to library</button>}
            <button className="btn danger" onClick={() => remove(v.id)}>Delete</button>
          </td></tr>))}
      </tbody></table>
      <VideoPreview video={videos.find((v) => v.id === selected)} />
      </div>)}
  </div>);
}
