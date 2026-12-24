"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { watchUser, logout, api } from "@/lib/firebase-client";

const nav = [["/library", "Library"], ["/generate", "Generate"], ["/accounts", "Accounts"], ["/schedule", "Schedule"], ["/autoqueue", "Auto-queue"], ["/analytics", "Analytics"]];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(); const router = useRouter();
  const [ready, setReady] = useState(false); const [workerDown, setWorkerDown] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const check = () => api("/api/status").then((r) => setWorkerDown(r.now - r.workerAt > 150_000)).catch(() => {});
    check(); const t = setInterval(check, 30_000); return () => clearInterval(t);
  }, [ready]);
  useEffect(() => watchUser((u) => { if (!u) router.replace("/login"); else setReady(true); }), [router]);
  if (!ready) return null;
  return (
    <div className="shell">
      <nav className="side">
        <h1>Social Poster</h1>
        {nav.map(([href, label]) => (<Link key={href} href={href} className={path.startsWith(href) ? "on" : ""}>{label}</Link>))}
        <div className="spacer" />
        <a href="#" onClick={(e) => { e.preventDefault(); logout(); }}>Sign out</a>
      </nav>
      <main className="main">{workerDown && <p className="msg err">The background worker is not running, so scheduled posts will not publish. Check the worker service on Render, or run npm run dev:worker locally.</p>}{children}</main>
    </div>
  );
}
