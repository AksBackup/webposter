"use client";
import { useState } from "react";
import { PlatformIcon, platformName } from "@/lib/platform-icons";

const PAGE_DAYS = 3;
const FILTERS = [["all", "All"], ["published", "Published"], ["scheduled", "Scheduled"], ["failed", "Failed"]] as const;
const PLATFORM_ORDER = ["youtube", "instagram", "facebook", "x", "reddit"];

const timeOf = (p: any): number => p.publishedAt ?? p.scheduledAt;
const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const statusOf = (p: any) => (p.status === "publishing" ? "scheduled" : p.status);

function dayLabel(day: number) {
  const diff = Math.round((day - dayStart(Date.now())) / 86_400_000);
  const date = new Date(day).toLocaleDateString([], { day: "numeric", month: "long", ...(new Date(day).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
  return diff === 0 ? `Today, ${date}` : diff === 1 ? `Tomorrow, ${date}` : diff === -1 ? `Yesterday, ${date}` : date;
}

/** Posts of one day with the same video, title and description become one card. */
function byDay(posts: any[]) {
  const days = new Map<number, Map<string, any[]>>();
  for (const p of posts) {
    const day = dayStart(timeOf(p));
    const groups = days.get(day) ?? new Map<string, any[]>();
    const key = JSON.stringify([p.videoId, p.title, p.caption ?? ""]);
    groups.set(key, [...(groups.get(key) ?? []), p]);
    days.set(day, groups);
  }
  const today = dayStart(Date.now());
  // upcoming days first (soonest at the top), then today and earlier, newest first
  return [...days.keys()].sort((a, b) => (a > today && b > today ? a - b : b - a)).map((day) => ({
    day, groups: [...days.get(day)!].map(([key, items]) => ({ id: `${day}:${key}`, items: items.sort((a, b) => timeOf(a) - timeOf(b)) }))
      .sort((a, b) => timeOf(b.items[0]) - timeOf(a.items[0])),
  }));
}

type Props = {
  posts: any[]; accounts: any[]; videos: any[]; copied: string; hasOlder: boolean;
  onLoadOlder: () => void; onRetry: (id: string) => void; onCancel: (id: string) => void; onCopy: (id: string, url: string) => void;
};

export default function History({ posts, accounts, videos, copied, hasOlder, onLoadOlder, onRetry, onCancel, onCopy }: Props) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [extraDays, setExtraDays] = useState(0);
  const accountName = new Map(accounts.map((a) => [a.id, a.displayName]));
  const videoName = new Map(videos.map((v) => [v.id, v.name]));

  const all = byDay(posts);
  const cutoff = dayStart(Date.now() - (PAGE_DAYS - 1) * 86_400_000);
  const recent = all.filter((d) => d.day >= cutoff);
  const older = all.filter((d) => d.day < cutoff);
  // "All" and "Published" show recent days. "Failed" and "Scheduled" search every day, so nothing gets missed.
  const paged = filter === "all" || filter === "published";
  const visible = (paged ? [...recent, ...older.slice(0, extraDays)] : all)
    .map((d) => ({ ...d, shown: d.groups.filter((g) => filter === "all" || g.items.some((p) => statusOf(p) === filter)) }))
    .filter((d) => d.shown.length);
  const hiddenDays = older.length - extraDays;
  const canLoadMore = paged && (hiddenDays > 0 || hasOlder);

  function loadMore() {
    setExtraDays((n) => n + PAGE_DAYS);
    if (hasOlder && hiddenDays <= PAGE_DAYS) onLoadOlder();
  }

  return (
    <section className="history">
      <div className="history-head">
        <h2>Queue and history</h2>
        <div className="row" role="group" aria-label="Filter by status">
          {FILTERS.map(([id, label]) => <button key={id} type="button" className={`btn ${filter === id ? "primary" : ""}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </div>

      {posts.length === 0 ? <div className="empty">Nothing scheduled yet.</div>
      : visible.length === 0 ? <div className="empty">{filter === "all" ? "Nothing in the last 3 days." : `No ${filter} posts to show.`}</div>
      : visible.map((d) => {
        const total = d.groups.reduce((n, g) => n + g.items.length, 0);
        return (
          <div key={d.day}>
            <div className="day-head"><h3>{dayLabel(d.day)}</h3><span>{d.groups.length} video{d.groups.length === 1 ? "" : "s"}, {total} post{total === 1 ? "" : "s"}</span></div>
            {d.shown.map((g) => {
              const first = g.items[0], last = g.items[g.items.length - 1];
              const count = (s: string) => g.items.filter((p) => statusOf(p) === s).length;
              const failed = count("failed"), waiting = count("scheduled"), published = count("published"), cancelled = count("cancelled");
              const summary = [failed && `${failed} failed`, waiting && `${waiting} scheduled`, published && `${published} published`, cancelled && `${cancelled} cancelled`].filter(Boolean).join(", ");
              const isOpen = open[g.id] ?? failed > 0;   // cards with a failure start open
              const platforms = [...new Set<string>(g.items.map((p) => p.platform))].sort((a, b) => PLATFORM_ORDER.indexOf(a) - PLATFORM_ORDER.indexOf(b));
              const name = videoName.get(first.videoId) ?? "Video";
              return (
                <article className="group" key={g.id}>
                  <button type="button" className="group-head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))}>
                    <span className="group-video" title={name}><span>{name}</span></span>
                    <span className="group-text">
                      <strong>{first.title}</strong>
                      {first.caption && <span className="group-caption">{first.caption}</span>}
                      <small>{clock(timeOf(first))}{clock(timeOf(last)) !== clock(timeOf(first)) && ` to ${clock(timeOf(last))}`}</small>
                    </span>
                    <span className="group-where">{platforms.map((p) => `${g.items.filter((x) => x.platform === p).length} ${platformName(p)}`).join(" · ")}</span>
                    <span className={`tag ${failed ? "failed" : waiting ? "scheduled" : published ? "published" : "cancelled"}`}>{summary}</span>
                    <span aria-hidden="true">{isOpen ? "▲" : "▼"}</span>
                  </button>
                  {isOpen && (
                    <div className="group-body">
                      {platforms.map((platform) => {
                        const rows = g.items.filter((p) => p.platform === platform);
                        return (
                          <div key={platform}>
                            <h4><PlatformIcon platform={platform} />{platformName(platform)} ({rows.length})</h4>
                            {rows.map((p) => (
                              <div className="post-row" key={p.id}>
                                <span className="post-account">{accountName.get(p.accountId) ?? "Removed account"}</span>
                                <span className="post-time">{clock(timeOf(p))}</span>
                                <span className="post-status"><span className={`tag ${p.status}`}>{p.status}</span></span>
                                <span className="post-actions">
                                  {p.url && (<>
                                    <a className="post-link" href={p.url} target="_blank" rel="noopener noreferrer">View post ↗</a>
                                    <button type="button" className="btn" onClick={() => onCopy(p.id, p.url)}>{copied === p.id ? "Copied" : "Copy"}</button>
                                  </>)}
                                  {p.status === "scheduled" && <button type="button" className="btn" onClick={() => onCancel(p.id)}>Cancel</button>}
                                  {p.status === "failed" && <button type="button" className="btn danger" onClick={() => onRetry(p.id)}>Retry</button>}
                                </span>
                                {p.error && <span className="post-error">{p.error}</span>}
                                {p.thumbnailError && <span className="post-error">Thumbnail not set: {p.thumbnailError}</span>}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        );
      })}
      {canLoadMore && <button type="button" className="btn load-more" onClick={loadMore}>Load more</button>}
    </section>
  );
}
