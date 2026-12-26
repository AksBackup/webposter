/** Hashtag parsing shared by the browser and the server. Works with Hindi and other scripts. */
const PATTERN = /#[\p{L}\p{M}\p{N}_]+/gu;
const HAS_LETTER = /\p{L}/u;

/** Unique hashtags in a text, lowercased, without the "#". Numbers-only tags like #1 are ignored. */
export function extractTags(text: string): string[] {
  return [...new Set((text.match(PATTERN) ?? []).map((t) => t.slice(1).toLowerCase()).filter((t) => HAS_LETTER.test(t) && t.length <= 100 && !/^__.*__$/.test(t)))];
}

/** Turns "reels, #AI  marketing" into ["reels", "ai", "marketing"]. */
export const parseTagList = (input: string) => extractTags(input.split(/[\s,]+/).filter(Boolean).map((t) => `#${t.replace(/^#+/, "")}`).join(" "));

export type TagStat = { tag: string; posts: number; views: number; avgViews: number; engagement: number };

export function tagStats(posts: { title?: string; caption?: string; metrics?: { views: number; likes: number; comments: number } }[]): TagStat[] {
  const map = new Map<string, { posts: number; views: number; likes: number; comments: number }>();
  for (const p of posts) {
    const m = p.metrics ?? { views: 0, likes: 0, comments: 0 };
    for (const tag of extractTags(`${p.title ?? ""} ${p.caption ?? ""}`)) {
      const s = map.get(tag) ?? { posts: 0, views: 0, likes: 0, comments: 0 };
      s.posts++; s.views += m.views; s.likes += m.likes; s.comments += m.comments;
      map.set(tag, s);
    }
  }
  return [...map].map(([tag, s]) => ({
    tag, posts: s.posts, views: s.views, avgViews: Math.round(s.views / s.posts),
    engagement: s.views ? +(((s.likes + s.comments) / s.views) * 100).toFixed(2) : 0,
  })).sort((a, b) => b.avgViews - a.avgViews || b.posts - a.posts);
}
