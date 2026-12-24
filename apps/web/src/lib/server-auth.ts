import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@sp/core";

export interface AuthedUser { uid: string; email: string }

/** Verifies the Firebase ID token and checks the email allowlist. Returns a user or a ready-made error response. */
export async function requireUser(req: NextRequest): Promise<AuthedUser | NextResponse> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  try {
    const decoded = await adminAuth().verifyIdToken(token, true);
    const email = (decoded.email ?? "").toLowerCase();
    const allowed = (process.env.ALLOWED_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!decoded.email_verified || !allowed.includes(email)) {
      return NextResponse.json({ error: "not allowed" }, { status: 403 });
    }
    return { uid: decoded.uid, email };
  } catch {
    return NextResponse.json({ error: "invalid token" }, { status: 401 });
  }
}

export const isErr = (v: AuthedUser | NextResponse): v is NextResponse => v instanceof NextResponse;
