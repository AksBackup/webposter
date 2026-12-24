"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

export default function Analytics() {
  const [data, setData] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(() => { api("/api/analytics").then(setData).catch((e) => setErr(e.message)); }, []);
  if (err) return <p className="msg err">{err}</p>;
  if (!data) return null;
  return (<>
    <h2>Analytics</h2>
    <p className="sub">Views and engagement are pulled from each platform every few hours. Engagement is (likes + comments) divided by views.</p>
    <h2 style={{ fontSize: 18 }}>By platform</h2>
    {data.platforms.length === 0 ? <div className="empty">Numbers appear after your first post has been published.</div> : (
      <table><thead><tr><th>Platform</th><th>Posts</th><th>Total views</th><th>Avg views per post</th><th>Engagement %</th></tr></thead><tbody>
        {data.platforms.map((p: any) => <tr key={p.name}><td>{p.name}</td><td>{p.posts}</td><td>{p.views.toLocaleString()}</td><td>{p.avgViews.toLocaleString()}</td><td>{p.engagement}</td></tr>)}
      </tbody></table>)}
    <h2 style={{ fontSize: 18, marginTop: 28 }}>Top videos</h2>
    {data.topVideos.length === 0 ? <div className="empty">No video data yet.</div> : (
      <table><thead><tr><th>Video</th><th>Posts</th><th>Views</th><th>Likes</th><th>Comments</th></tr></thead><tbody>
        {data.topVideos.map((v: any) => <tr key={v.videoId}><td>{v.name}</td><td>{v.posts}</td><td>{v.views.toLocaleString()}</td><td>{v.likes}</td><td>{v.comments}</td></tr>)}
      </tbody></table>)}
  </>);
}
