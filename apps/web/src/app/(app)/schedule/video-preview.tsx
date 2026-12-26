"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/firebase-client";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Grabs five still frames from the video in the browser. Calls onFrame as each one is ready; returns a cancel function. */
function grabFrames(url: string, onFrame: (f: { at: number; src: string }) => void) {
  const v = document.createElement("video");
  const canvas = document.createElement("canvas");
  let times: number[] = [], i = 0, stopped = false;
  v.muted = true; v.preload = "auto";
  v.onloadedmetadata = () => {
    if (!Number.isFinite(v.duration) || !v.videoWidth) return;
    times = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => f * v.duration);
    canvas.width = 240; canvas.height = Math.round((240 * v.videoHeight) / v.videoWidth);
    v.currentTime = times[0];
  };
  v.onseeked = () => {
    if (stopped) return;
    canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
    onFrame({ at: times[i], src: canvas.toDataURL("image/jpeg", 0.7) });
    if (++i < times.length) v.currentTime = times[i];
  };
  v.src = url;
  return () => { stopped = true; v.removeAttribute("src"); v.load(); };
}

export default function VideoPreview({ video }: { video?: any }) {
  const [url, setUrl] = useState(""); const [error, setError] = useState("");
  const [duration, setDuration] = useState(0);
  const [frames, setFrames] = useState<{ at: number; src: string }[]>([]);
  const [player, setPlayer] = useState<HTMLVideoElement | null>(null);
  const id: string | undefined = video?.id;

  useEffect(() => {
    setUrl(""); setError(""); setDuration(0); setFrames([]);
    if (!id) return;
    let stale = false;
    api(`/api/videos/${id}/preview`, { method: "POST" })
      .then((r) => { if (!stale) setUrl(r.url); })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [id]);

  useEffect(() => (url ? grabFrames(url, (f) => setFrames((all) => [...all, f])) : undefined), [url]);

  return (
    <aside className="card preview">
      <h4>Selected Video</h4>
      {!video ? <div className="empty">Choose a video to preview it here.</div> : (<>
        <p className="preview-name"><span className="dot" />{video.name}{duration > 0 && ` (${clock(duration)})`}</p>
        <div className="player">
          {url && <video key={url} ref={setPlayer} src={url} controls preload="metadata" playsInline
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onError={() => setError("This browser cannot play this video. It can still be scheduled.")} />}
        </div>
        {error && <p className="msg err">{error}</p>}
        {frames.length > 0 && (<>
          <p className="note">Selected Video Thumbnails</p>
          <div className="frames">
            {frames.map((f) => (
              <button type="button" key={f.at} onClick={() => { if (player) player.currentTime = f.at; }} aria-label={`Jump to ${clock(f.at)}`}>
                <img src={f.src} alt="" /><span>{clock(f.at)}</span>
              </button>
            ))}
          </div>
        </>)}
        <p className="preview-meta">File: {video.name}{duration > 0 && ` • Duration: ${clock(duration)}`}{video.sizeBytes > 0 && ` • Size: ${(video.sizeBytes / 1_048_576).toFixed(video.sizeBytes < 10_485_760 ? 1 : 0)} MB`}</p>
      </>)}
    </aside>
  );
}
