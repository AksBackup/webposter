import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

export function serviceAccount(): Record<string, string> {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not set");
  return JSON.parse(raw);
}

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  return initializeApp({ credential: cert(serviceAccount() as any) });
}

export const db = () => getFirestore(app());
export const adminAuth = () => getAuth(app());
