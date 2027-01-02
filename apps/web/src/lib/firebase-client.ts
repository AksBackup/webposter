"use client";
import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, type User, type Auth } from "firebase/auth";
import type { FirebaseWebConfig } from "./firebase-config";

declare global { interface Window { __FIREBASE_CONFIG__?: FirebaseWebConfig } }

// Firebase starts in the browser only. The config is put on window by app/layout.tsx.
function createAuth(): Auth {
  return getAuth(getApps()[0] ?? initializeApp(window.__FIREBASE_CONFIG__ ?? {}));
}

export const auth: Auth = typeof window === "undefined" ? (undefined as unknown as Auth) : createAuth();
export const loginWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);
export const loginWithEmail = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const verifyEmail = (user: User) => sendEmailVerification(user);
export const watchUser = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

/** fetch() that attaches the current user's ID token. */
export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `request failed (${res.status})`);
  return body as T;
}
