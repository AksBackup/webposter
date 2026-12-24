"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loginWithGoogle, watchUser, logout, api } from "@/lib/firebase-client";

export default function Login() {
  const router = useRouter();
  const [err, setErr] = useState("");
  useEffect(() => watchUser((u) => { if (u) router.replace("/library"); }), [router]);

  async function go() {
    setErr("");
    try {
      await loginWithGoogle();
      await api("/api/accounts");            // 403 here means the email is not on the allowlist
    } catch (e: any) {
      await logout();
      setErr(e.message === "not allowed" ? "This Google account is not on the allowed list." : e.message);
    }
  }
  return (
    <main className="login">
      <div className="panel">
        <h2>Social Poster</h2>
        <p className="sub">Sign in with an approved Google account.</p>
        {err && <p className="msg err">{err}</p>}
        <button className="btn primary" onClick={go}>Sign in with Google</button>
      </div>
    </main>
  );
}
