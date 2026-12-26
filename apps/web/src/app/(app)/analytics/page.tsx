"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";
import { PlatformIcon, platformName } from "@/lib/platform-icons";

const RANGES: [number, string][] = [[7, "Last 7 Days"], [30, "Last 30 Days"], [90, "Last 90 Days"], [0, "All time"]];

/** Views of the posts published in each slice of the period, oldest first. */
function buckets(points: { at: number; views: number }[], days: number, count = 12) {
  const now = Date.now();
  const start = days ? now - days * 86_400_000 : Math.min(now - 86_400_000, ...points.map((p) => p.at));
  const size = (now - start) / Math.min(count, days || count);
  const out = Array.from({ length: Math.min(count, days || count) }, (_, i) => ({ from: start + i * size, views: 0 }));
  for (const p of points) out[Math.max(0, Math.min(out.length - 1, Math.floor((p.at - start) / size)))].views += p.views;
  return out;
}

function Sparkline({ data }: { data: { from: number; views: number }[] }) {
  const W = 400, H = 44, max = Math.max(1, ...data.map((d) => d.views));
  const xy = data.map((d, i) => [(i / Math.max(1, data.length - 1)) * W, H - 3 - (d.views / max) * (H - 8)]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Views by publish date">
      <path d={`${line} L${W},${H} L0,${H} Z`} className="spark-area" />
      <path d={line} className="spark-line" vectorEffect="non-scaling-stroke" />
      {data.map((d, i) => (
        <rect key={i} x={xy[i][0] - W / data.length / 2} y={0} width={W / data.length} height={H} fill="transparent">
          <title>{`${new Date(d.from).toLocaleDateString()}: ${d.views.toLocaleString()} views`}</title>
        </rect>
      ))}
    </svg>
  );
}

const Meter = ({ value, max }: { value: number; max: number }) => (
  <div className="meter"><span style={{ width: `${value > 0 && max > 0 ? Math.max(1.5, (value / max) * 100) : 0.4}%` }} /></div>
);

export default function Analytics() {
  const [data, setData] = useState<any>(null); const [err, setErr] = useState("");
  const [view, setView] = useState<"table" | "graph">("graph");
  const [platform, setPlatform] = useState(""); const [days, setDays] = useState(30);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let stale = false;
    setErr("");
    api(`/api/analytics?platform=${platform}&days=${days}`)
      .then((d) => { if (!stale) setData(d); })
      .catch((e) => { if (!stale) setErr(e.message); });
    return () => { stale = true; };
  }, [platform, days]);

  if (err) return <p className="msg err">{err}</p>;
  if (!data) return null;

  const rows: any[] = data.platforms;
  const sum = (k: string) => rows.reduce((n, p) => n + p[k], 0);
  const posts = sum("posts"), views = sum("views");
  const engagement = views ? +(((sum("likes") + sum("comments")) / views) * 100).toFixed(2) : 0;
  const rangeLabel = RANGES.find(([d]) => d === days)![1];
  const filterLabel = `${platform ? platformName(platform) : "All platforms"} • ${rangeLabel}`;
  const where = platform ? platformName(platform) : "all";
  const topMax = Math.max(0, ...data.topVideos.map((v: any) => v.views));

  const cards = [
    { label: "Total Posts", value: posts.toLocaleString(), note: platform ? `Across all ${where} accounts` : "Across all accounts", icon: "M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" },
    { label: "Total Views", value: views.toLocaleString(), note: platform ? `${where} views` : "Views on every platform", icon: "M3 17l6-6 4 4 8-8M15 7h6v6" },
    { label: "Avg Views per Post", value: (posts ? Math.round(views / posts) : 0).toLocaleString(), note: "Per video average" },
    { label: "Engagement %", value: `${engagement}%`, note: "(likes + comments) / views" },
  ];

  return (<div className="wide">
    <div className="page-head">
      <div>
        <h2>Analytics</h2>
        <p className="sub">Views and engagement are pulled from each platform every few hours. Engagement is (likes + comments) divided by views.</p>
      </div>
      <div className="head-tools">
        <div className="seg" role="group" aria-label="View">
          {(["table", "graph"] as const).map((v) => (
            <button key={v} type="button" className={view === v ? "on" : ""} aria-pressed={view === v} onClick={() => setView(v)}>{v === "table" ? "▦ Table" : "▮ Graph"}</button>
          ))}
        </div>
        <div className="filter" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
          <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{filterLabel} ▾</button>
          {open && (<div className="filter-menu">
            <label>Platform</label>
            <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="">All platforms</option>
              {data.availablePlatforms.map((p: string) => <option key={p} value={p}>{platformName(p)}</option>)}
            </select>
            <label>Published in</label>
            <select value={days} onChange={(e) => setDays(+e.target.value)}>{RANGES.map(([d, l]) => <option key={d} value={d}>{l}</option>)}</select>
          </div>)}
        </div>
      </div>
    </div>

    <div className="stats">
      {cards.map((c) => (
        <div className="stat" key={c.label}>
          <div className="stat-top">{c.label}{c.icon && <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={c.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>
          <strong>{c.value}</strong>
          <small>{c.note}</small>
        </div>
      ))}
    </div>

    <h3>By platform</h3>
    {rows.length === 0 ? <div className="empty">No published posts for this filter. Numbers appear after a post has been published.</div>
    : view === "table" ? (
      <table><thead><tr><th>Platform</th><th>Posts</th><th>Total views</th><th>Avg views per post</th><th>Engagement %</th></tr></thead><tbody>
        {rows.map((p) => <tr key={p.name}><td>{platformName(p.name)}</td><td>{p.posts}</td><td>{p.views.toLocaleString()}</td><td>{p.avgViews.toLocaleString()}</td><td>{p.engagement}</td></tr>)}
      </tbody></table>
    ) : rows.map((p) => {
      const top = Math.max(1, p.posts, p.views, p.avgViews);
      const share = data.allViews ? Math.round((p.views / data.allViews) * 100) : 0;
      const bars = [
        ["Posts", p.posts.toLocaleString(), p.posts / top], ["Total Views", p.views.toLocaleString(), p.views / top],
        ["Avg Views", p.avgViews.toLocaleString(), p.avgViews / top], ["Engagement Rate", `${p.engagement}%`, p.engagement / 100],
      ] as [string, string, number][];
      return (
        <div className="card platform-card" key={p.name}>
          <div className="card-head"><h4>{platformName(p.name)} performance</h4><span className="row"><PlatformIcon platform={p.name} /><span className="tag">{p.name}</span></span></div>
          <div className="platform-body">
            <div className="mini-bars">
              {bars.map(([label, value, ratio]) => (
                <div key={label}><b>{value}</b><i style={{ height: Math.max(6, Math.min(1, ratio) * 30) }} /><span>{label}</span></div>
              ))}
            </div>
            <div>
              <Sparkline data={buckets(data.points.filter((x: any) => x.platform === p.name), days)} />
              <Meter value={p.views} max={data.allViews} />
              <p className="note">{p.posts} Posts • {p.views.toLocaleString()} Total Views • {p.engagement}% Engagement • {share}% of all views</p>
            </div>
          </div>
        </div>
      );
    })}

    <h3>Top videos</h3>
    {data.topVideos.length === 0 ? <div className="empty">No video data yet.</div>
    : view === "table" ? (
      <table><thead><tr><th>Video</th><th>Posts</th><th>Views</th><th>Likes</th><th>Comments</th></tr></thead><tbody>
        {data.topVideos.map((v: any) => <tr key={v.videoId}><td>{v.name}</td><td>{v.posts}</td><td>{v.views.toLocaleString()}</td><td>{v.likes}</td><td>{v.comments}</td></tr>)}
      </tbody></table>
    ) : (
      <div className="card">
        {data.topVideos.map((v: any) => (
          <div className="top-row" key={v.videoId}>
            <span className="top-name" title={v.name}>{v.name}</span>
            <div>
              <Meter value={v.views} max={topMax} />
              <p className="note">{v.views.toLocaleString()} views • {v.posts} post{v.posts === 1 ? "" : "s"} • {v.likes} like{v.likes === 1 ? "" : "s"} • {v.comments} comment{v.comments === 1 ? "" : "s"}</p>
            </div>
          </div>
        ))}
      </div>
    )}
    <h3>Hashtags</h3>
    {!data.hashtags?.length ? <div className="empty">No hashtags yet. Add them to a title or caption and they show up here after the post is published.</div>
    : view === "table" ? (
      <table><thead><tr><th>Hashtag</th><th>Posts</th><th>Views</th><th>Avg views per post</th><th>Engagement %</th></tr></thead><tbody>
        {data.hashtags.map((h: any) => <tr key={h.tag}><td>#{h.tag}</td><td>{h.posts}</td><td>{h.views.toLocaleString()}</td><td>{h.avgViews.toLocaleString()}</td><td>{h.engagement}</td></tr>)}
      </tbody></table>
    ) : (
      <div className="card">
        {data.hashtags.map((h: any) => (
          <div className="top-row" key={h.tag}>
            <span className="top-name" title={`#${h.tag}`}>#{h.tag}</span>
            <div>
              <Meter value={h.avgViews} max={data.hashtags[0].avgViews} />
              <p className="note">{h.avgViews.toLocaleString()} avg views • {h.posts} post{h.posts === 1 ? "" : "s"} • {h.engagement}% engagement</p>
            </div>
          </div>
        ))}
      </div>
    )}
    {data.hashtags?.length > 0 && <p className="note">Ranked by average views of the posts that used each tag. A tag used on only one or two posts says little yet.</p>}
  </div>);
}
