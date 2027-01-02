"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { loginWithGoogle, loginWithEmail, resetPassword, verifyEmail, watchUser, logout, api } from "@/lib/firebase-client";

function authMessage(e: any): string {
  switch (e?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Wrong email or password.";
    case "auth/invalid-email": return "That email address is not valid.";
    case "auth/user-disabled": return "This account is disabled.";
    case "auth/too-many-requests": return "Too many attempts. Wait a few minutes and try again.";
    case "auth/operation-not-allowed": return "Email/password sign-in is not enabled in Firebase.";
    default: return e?.message ?? "Sign in failed.";
  }
}

export default function Login() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const checking = useRef(false);            // holds the auto-redirect while an email login is being checked
  useEffect(() => watchUser((u) => { if (u && !checking.current) router.replace("/library"); }), [router]);

  async function go() {
    setErr(""); setOk("");
    try {
      await loginWithGoogle();
      await api("/api/accounts");            // 403 here means the email is not on the allowlist
    } catch (e: any) {
      await logout();
      setErr(e.message === "not allowed" ? "This Google account is not on the allowed list." : e.message);
    }
  }
  async function goEmail(e: FormEvent) {
    e.preventDefault();
    setErr(""); setOk(""); setBusy(true);
    checking.current = true;
    try {
      const { user } = await loginWithEmail(email.trim(), password);
      if (!user.emailVerified) {             // the server only accepts verified emails
        await verifyEmail(user);
        await logout();
        setOk("We sent a verification link to your email. Open it, then sign in again.");
        return;
      }
      await api("/api/accounts");            // 403 here means the email is not on the allowlist
      router.replace("/library");
    } catch (e: any) {
      await logout();
      setErr(e.message === "not allowed" ? "This account is not on the allowed list." : authMessage(e));
    } finally {
      checking.current = false;
      setBusy(false);
    }
  }

  async function forgot() {
    setErr(""); setOk("");
    if (!email.trim()) { setErr("Enter your email first."); return; }
    try {
      await resetPassword(email.trim());
      setOk("If this email has an account, a link to set your password has been sent. Check spam too.");
    } catch (e: any) {
      setErr(authMessage(e));
    }
  }

  return (
    <main className="login">
      <div className="panel">
        <h2>Social Poster</h2>
        <p className="sub">Sign in with an approved account.</p>
        {err && <p className="msg err">{err}</p>}
        {ok && <p className="msg ok">{ok}</p>}
        <form onSubmit={goEmail}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <button className="btn primary" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
            <button className="btn" type="button" onClick={forgot}>Set / forgot password</button>
          </p>
        </form>
        <p className="note">or</p>
        <button className="btn" onClick={go}>Sign in with Google</button>
      </div>
    </main>
  );
}
