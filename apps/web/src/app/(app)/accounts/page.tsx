"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

const PLATFORMS = [
  { id: "youtube", label: "Connect YouTube", path: "/api/accounts/youtube/connect" },
  { id: "meta", label: "Connect Facebook + Instagram", path: "/api/accounts/meta/connect" },
  { id: "reddit", label: "Connect Reddit", path: "/api/accounts/reddit/connect" },
  { id: "x", label: "Connect X", path: "/api/accounts/x/connect" },
];

export default function Accounts() {
  const [accounts, setAccounts] = useState<any[]>([]); const [msg, setMsg] = useState("");
  const load = useCallback(async () => { try { setAccounts((await api("/api/accounts")).accounts); } catch (e: any) { setMsg(e.message); } }, []);
  useEffect(() => { load(); const q = new URLSearchParams(location.search); if (q.get("error")) setMsg(`Connection failed: ${q.get("error")}`); }, [load]);

  async function connect(path: string) { try { const { url } = await api(path); location.href = url; } catch (e: any) { setMsg(e.message); } }
  const patch = async (id: string, body: object) => { await api(`/api/accounts/${id}`, { method: "PATCH", body: JSON.stringify(body) }); load(); };
  const remove = async (id: string) => { if (confirm("Disconnect this account?")) { await api(`/api/accounts/${id}`, { method: "DELETE" }); load(); } };

  return (<>
    <h2>Connected accounts</h2>
    <p className="sub">Connect as many accounts per platform as you need. One Facebook login adds every Page you manage and the Instagram account linked to each. Each account has its own daily limit and minimum gap between posts, kept below the platform limits.</p>
    {msg && <p className="msg err">{msg}</p>}
    <div className="row" style={{ marginBottom: 16 }}>
      {PLATFORMS.map((p) => (<button key={p.id} className="btn primary" disabled={!p.path} onClick={() => connect(p.path)}>{p.label}</button>))}
    </div>
    {accounts.length === 0 ? <div className="empty">No accounts connected. Choose Connect YouTube to add your first channel.</div> : (
      <table><thead><tr><th>Account</th><th>Platform</th><th>Status</th><th>Per day</th><th>Min gap (min)</th><th></th></tr></thead><tbody>
        {accounts.map((a) => (<tr key={a.id}>
          <td>{a.displayName}</td><td>{a.platform}</td><td><span className={`tag ${a.status}`}>{a.status.replace("_", " ")}</span></td>
          <td><input type="number" min={1} max={10} defaultValue={a.dailyCap} style={{ width: 70 }} onBlur={(e) => patch(a.id, { dailyCap: +e.target.value })} /></td>
          <td><input type="number" min={15} defaultValue={a.minGapMinutes} style={{ width: 80 }} onBlur={(e) => patch(a.id, { minGapMinutes: +e.target.value })} /></td>
          <td className="row" style={{ justifyContent: "flex-end" }}>
            {a.status === "needs_reauth" && <button className="btn" onClick={() => connect(a.platform === "youtube" ? "/api/accounts/youtube/connect" : a.platform === "reddit" ? "/api/accounts/reddit/connect" : a.platform === "x" ? "/api/accounts/x/connect" : "/api/accounts/meta/connect")}>Reconnect</button>}
            <button className="btn" onClick={() => patch(a.id, { status: a.status === "paused" ? "active" : "paused" })}>{a.status === "paused" ? "Resume" : "Pause"}</button>
            <button className="btn danger" onClick={() => remove(a.id)}>Disconnect</button>
          </td></tr>))}
      </tbody></table>)}
  </>);
}
