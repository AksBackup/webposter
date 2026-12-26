import { db, metaPermalink, type Account } from "@sp/core";

/** Adds `url` (the live post) to each published post. Instagram and Facebook links are looked up once, then saved. */
export async function withLinks(posts: any[]) {
  let lookups = 0;
  return Promise.all(posts.map(async (p) => {
    const id: string | undefined = p.platformPostId;
    if (p.status !== "published" || !id || p.url) return p;
    if (p.platform === "youtube") return { ...p, url: `https://youtu.be/${id}` };
    if (p.platform === "x") return { ...p, url: `https://x.com/i/status/${id}` };
    if (p.platform === "reddit") return { ...p, url: `https://redd.it/${id.replace(/^t3_/, "")}` };
    if ((p.platform === "instagram" || p.platform === "facebook") && lookups++ < 10) {
      try {
        const acc = await db().collection("accounts").doc(p.accountId).get();
        if (!acc.exists) return p;
        const url = await metaPermalink({ id: acc.id, ...acc.data() } as Account, id);
        if (!url) return p;
        await db().collection("posts").doc(p.id).update({ url });
        return { ...p, url };
      } catch {
        return p; // token expired or post removed: show no link, try again next time
      }
    }
    return p;
  }));
}
