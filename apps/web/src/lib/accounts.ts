import { db, encrypt, DEFAULTS, type Platform } from "@sp/core";

/** Creates or refreshes a connected account, matched on platform + external id. Keeps the user's cap settings on reconnect. */
export async function upsertAccount(platform: Platform, externalId: string, displayName: string, token: string, uid: string) {
  const col = db().collection("accounts");
  const existing = await col.where("platform", "==", platform).where("externalId", "==", externalId).limit(1).get();
  const data = { platform, externalId, displayName, encRefreshToken: encrypt(token), status: "active" };
  if (existing.empty) await col.add({ ...data, ...DEFAULTS[platform], createdAt: Date.now(), connectedBy: uid });
  else await existing.docs[0].ref.update(data);
}
