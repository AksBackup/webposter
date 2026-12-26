import { google, drive_v3 } from "googleapis";
import type { Readable } from "stream";
import { serviceAccount, db } from "./firebase";
import { oauthClient } from "./google-oauth";
import { decrypt } from "./crypto";

/**
 * Drive access has two modes:
 *  1. Owner OAuth (recommended): you click "Connect Google Drive" once. The app then acts as you,
 *     so no folder sharing is needed and uploads work in a normal My Drive.
 *  2. Service account fallback: folders must be shared with its client_email. Cannot upload to My Drive (no storage quota).
 */
let cached: { drive: drive_v3.Drive; mode: "owner" | "service"; at: number } | null = null;

export async function drive(): Promise<drive_v3.Drive> {
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.drive;
  const s = await db().collection("settings").doc("drive").get();
  let d: drive_v3.Drive;
  let mode: "owner" | "service";
  if (s.exists && s.get("encRefreshToken")) {
    const auth = oauthClient();
    auth.setCredentials({ refresh_token: decrypt(s.get("encRefreshToken")) });
    d = google.drive({ version: "v3", auth });
    mode = "owner";
  } else {
    const sa = serviceAccount();
    const auth = new google.auth.JWT({ email: sa.client_email, key: sa.private_key, scopes: ["https://www.googleapis.com/auth/drive"] });
    d = google.drive({ version: "v3", auth });
    mode = "service";
  }
  cached = { drive: d, mode, at: Date.now() };
  return d;
}

export async function driveMode(): Promise<"owner" | "service"> {
  await drive();
  return cached!.mode;
}

export function resetDriveCache() { cached = null; }

export async function listVideos(folderId: string) {
  const out: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;
  do {
    const res = await (await drive()).files.list({
      q: `'${folderId}' in parents and trashed = false and mimeType contains 'video/'`,
      fields: "nextPageToken, files(id,name,mimeType,size,createdTime)",
      pageSize: 200, pageToken, supportsAllDrives: true, includeItemsFromAllDrives: true,
    });
    out.push(...(res.data.files ?? []));
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

export async function moveFile(fileId: string, toFolderId: string) {
  const d = await drive();
  const meta = await d.files.get({ fileId, fields: "parents", supportsAllDrives: true });
  await d.files.update({
    fileId, addParents: toFolderId, removeParents: (meta.data.parents ?? []).join(","),
    supportsAllDrives: true, fields: "id",
  });
}

export async function downloadStream(fileId: string): Promise<Readable> {
  const res = await (await drive()).files.get({ fileId, alt: "media", supportsAllDrives: true }, { responseType: "stream" });
  return res.data as unknown as Readable;
}

/** Streams a file (optionally one byte range of it), for in-browser video preview and seeking. */
export async function downloadRange(fileId: string, range?: string) {
  const res = await (await drive()).files.get(
    { fileId, alt: "media", supportsAllDrives: true },
    { responseType: "stream", headers: range ? { Range: range } : {} },
  );
  const headers = res.headers as unknown as Record<string, string | undefined>;
  return { body: res.data as unknown as Readable, status: res.status, contentLength: headers["content-length"], contentRange: headers["content-range"] };
}

export async function deleteFile(fileId: string) {
  await (await drive()).files.delete({ fileId, supportsAllDrives: true });
}

export async function uploadFile(folderId: string, name: string, mimeType: string, body: Readable) {
  const res = await (await drive()).files.create({
    requestBody: { name, parents: [folderId] },
    media: { mimeType, body },
    fields: "id,name,mimeType,size",
    supportsAllDrives: true,
  });
  return res.data;
}
