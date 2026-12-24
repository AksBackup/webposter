"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

export default function AutoQueue() {
  const [rules, setRules] = useState<any[]>([]); const [accounts, setAccounts] = useState<any[]>([]);
  const [name, setName] = useState(""); const [picked, setPicked] = useState<string[]>([]); const [times, setTimes] = useState("09:00, 18:00");
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone); const [privacy, setPrivacy] = useState("public"); const [caption, setCaption] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [r, a] = await Promise.all([api("/api/rules"), api("/api/accounts")]);
    setRules(r.rules); setAccounts(a.accounts.filter((x: any) => x.platform !== "reddit"));
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try {
      await api("/api/rules", { method: "POST", body: JSON.stringify({ name, accountIds: picked, timesOfDay: times.split(",").map((t) => t.trim()).filter(Boolean), timezone: tz, privacy, caption }) });
      setName(""); setPicked([]); setCaption(""); load();
    } catch (e: any) { setErr(e.message); }
  }
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.displayName ?? "removed account";

  return (<>
    <h2>Auto-queue</h2>
    <p className="sub">Set it once. At each time of day, the app takes the oldest unused video in your library and schedules it to the chosen accounts, a few minutes apart. Videos already posted to an account are skipped for that account. Reddit is not included, since it needs a subreddit per post.</p>
    <form className="panel" onSubmit={create}>
      <label>Rule name</label><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Daily shorts" />
      <label>Accounts</label>
      <div className="checks">{accounts.length === 0 && <span className="sub">Connect an account first.</span>}
        {accounts.map((a) => (<label key={a.id}><input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />{a.displayName} ({a.platform})</label>))}</div>
      <div className="row">
        <div><label>Times (24h, comma separated)</label><input value={times} onChange={(e) => setTimes(e.target.value)} /></div>
        <div><label>Timezone</label><input value={tz} onChange={(e) => setTz(e.target.value)} /></div>
        <div><label>Visibility</label><select value={privacy} onChange={(e) => setPrivacy(e.target.value)}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></div>
      </div>
      <label>Caption for every post (the title is taken from the file name)</label><textarea rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} />
      {err && <p className="msg err">{err}</p>}
      <button className="btn primary" disabled={!picked.length}>Create rule</button>
    </form>

    <h2 style={{ fontSize: 18 }}>Your rules</h2>
    {rules.length === 0 ? <div className="empty">No rules yet.</div> : (
      <table><thead><tr><th>Rule</th><th>Accounts</th><th>Times</th><th>Status</th><th></th></tr></thead><tbody>
        {rules.map((r) => (<tr key={r.id}><td>{r.name}</td><td>{r.accountIds.map(nameOf).join(", ")}</td><td>{r.timesOfDay.join(", ")}<div className="sub" style={{ margin: 0 }}>{r.timezone}</div></td>
          <td><span className={`tag ${r.enabled ? "active" : "paused"}`}>{r.enabled ? "on" : "paused"}</span>{r.lastError && <div className="sub" style={{ margin: 0 }}>{r.lastError}</div>}</td>
          <td className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={async () => { await api(`/api/rules/${r.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !r.enabled }) }); load(); }}>{r.enabled ? "Pause" : "Resume"}</button>
            <button className="btn danger" onClick={async () => { if (confirm("Delete this rule?")) { await api(`/api/rules/${r.id}`, { method: "DELETE" }); load(); } }}>Delete</button>
          </td></tr>))}
      </tbody></table>)}
  </>);
}
