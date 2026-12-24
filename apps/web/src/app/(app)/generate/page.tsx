"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

export default function Generate() {
  const [providers, setProviders] = useState<any[]>([]); const [jobs, setJobs] = useState<any[]>([]);
  const [provider, setProvider] = useState(""); const [prompt, setPrompt] = useState(""); const [aspect, setAspect] = useState("9:16");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await api("/api/ai"); setProviders(r.providers); setJobs(r.jobs);
    setProvider((p) => p || r.providers.find((x: any) => x.enabled)?.id || "");
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); const t = setInterval(() => load().catch(() => {}), 15000); return () => clearInterval(t); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    try { await api("/api/ai", { method: "POST", body: JSON.stringify({ provider, prompt, aspect }) }); setMsg("Generation started. It usually takes a few minutes, then the video appears in your library."); setPrompt(""); load(); }
    catch (e: any) { setErr(e.message); }
  }

  return (<>
    <h2>Generate a video</h2>
    <p className="sub">Describe the video. When it finishes, it is saved to your Drive Library folder and shows up in the library, marked as AI-generated.</p>
    <form className="panel" onSubmit={submit}>
      <label>Generator</label>
      <select value={provider} onChange={(e) => setProvider(e.target.value)}>
        {providers.map((p) => <option key={p.id} value={p.id} disabled={!p.enabled}>{p.label}{p.enabled ? "" : " (not set up)"}</option>)}
      </select>
      <label>Prompt</label><textarea rows={4} required value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <label>Shape</label>
      <select value={aspect} onChange={(e) => setAspect(e.target.value)}><option value="9:16">Vertical 9:16 (Reels, Shorts)</option><option value="16:9">Wide 16:9</option></select>
      {err && <p className="msg err">{err}</p>}{msg && <p className="msg ok">{msg}</p>}
      <button className="btn primary" disabled={!provider}>Generate</button>
    </form>
    <h2 style={{ fontSize: 18 }}>Recent jobs</h2>
    {jobs.length === 0 ? <div className="empty">No generations yet.</div> : (
      <table><thead><tr><th>Prompt</th><th>Generator</th><th>Status</th></tr></thead><tbody>
        {jobs.map((j) => (<tr key={j.id}><td>{j.prompt}</td><td>{j.provider}</td>
          <td><span className={`tag ${j.status === "done" ? "published" : j.status === "failed" ? "failed" : "scheduled"}`}>{j.status}</span>{j.error && <div className="sub" style={{ margin: 0 }}>{j.error}</div>}</td></tr>))}
      </tbody></table>)}
  </>);
}
