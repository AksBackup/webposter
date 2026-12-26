"use client";
import { useRef, useState } from "react";
import { api } from "@/lib/firebase-client";
import { extractTags, parseTagList } from "@/lib/hashtags";

export type BankTag = { tag: string; posts: number; avgViews: number };
const note = (t: BankTag) => (t.posts ? `${t.avgViews.toLocaleString()} avg views` : "not used yet");

/** Title or caption box that suggests saved hashtags while you type "#...". */
export function HashtagInput({ value, onChange, bank, multiline, maxLength, required }: {
  value: string; onChange: (v: string) => void; bank: BankTag[]; multiline?: boolean; maxLength?: number; required?: boolean;
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const [typing, setTyping] = useState<{ start: number; end: number; q: string } | null>(null);
  const [active, setActive] = useState(0);
  const used = extractTags(value);
  const matches = typing ? bank.filter((t) => t.tag.startsWith(typing.q) && t.tag !== typing.q && !used.includes(t.tag)).slice(0, 6) : [];

  function detect(el: HTMLInputElement | HTMLTextAreaElement) {
    const end = el.selectionStart ?? 0;
    const m = el.value.slice(0, end).match(/#([\p{L}\p{M}\p{N}_]*)$/u);
    setTyping(m ? { start: end - m[0].length, end, q: m[1].toLowerCase() } : null);
    setActive(0);
  }
  function pick(tag: string) {
    if (!typing) return;
    const insert = `#${tag} `;
    const next = value.slice(0, typing.start) + insert + value.slice(typing.end).replace(/^ /, "");
    if (maxLength && next.length > maxLength) return setTyping(null);
    onChange(next); setTyping(null);
    const caret = typing.start + insert.length;
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(caret, caret); });
  }

  const props = {
    ref, value, maxLength, required,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { onChange(e.target.value); detect(e.target); },
    onClick: (e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => detect(e.currentTarget),
    onBlur: () => setTyping(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!matches.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length); }
      else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[active].tag); }
      else if (e.key === "Escape") setTyping(null);
    },
  };
  return (
    <div className="tag-input">
      {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
      {matches.length > 0 && (
        <ul className="tag-menu" role="listbox" aria-label="Saved hashtags">
          {matches.map((t, i) => (
            <li key={t.tag} role="option" aria-selected={i === active} className={i === active ? "on" : ""}
              onMouseDown={(e) => { e.preventDefault(); pick(t.tag); }} onMouseEnter={() => setActive(i)}>
              <span>#{t.tag}</span><small>{note(t)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Saved hashtags: click one to add it to the caption, or add and remove them. */
export function HashtagBank({ bank, text, onUse, onChanged }: { bank: BankTag[]; text: string; onUse: (tag: string) => void; onChanged: () => void }) {
  const [draft, setDraft] = useState(""); const [error, setError] = useState("");
  const used = extractTags(text);
  const unsaved = used.filter((t) => !bank.some((b) => b.tag === t));

  async function save(tags: string) {
    setError("");
    if (!parseTagList(tags).length) return;
    try { await api("/api/hashtags", { method: "POST", body: JSON.stringify({ tags }) }); setDraft(""); onChanged(); }
    catch (e: any) { setError(e.message); }
  }
  async function remove(tag: string) {
    setError("");
    try { await api(`/api/hashtags?tag=${encodeURIComponent(tag)}`, { method: "DELETE" }); onChanged(); }
    catch (e: any) { setError(e.message); }
  }

  return (
    <div className="tag-bank">
      <label>Hashtag bank</label>
      <div className="chips">
        {bank.length === 0 && <span className="note">No saved hashtags yet.</span>}
        {bank.map((t) => (
          <span className="chip" key={t.tag}>
            <button type="button" onClick={() => onUse(t.tag)} disabled={used.includes(t.tag)} title={`Add to caption (${note(t)})`}>#{t.tag}</button>
            <button type="button" onClick={() => remove(t.tag)} aria-label={`Remove #${t.tag} from the bank`}>×</button>
          </span>
        ))}
      </div>
      <div className="tag-add">
        <input placeholder="Add hashtags, e.g. ai marketing reels" value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(draft); } }} />
        <button type="button" className="btn" onClick={() => save(draft)}>Save</button>
      </div>
      {unsaved.length > 0 && <button type="button" className="btn" onClick={() => save(unsaved.join(" "))}>Save new tags from this post: {unsaved.map((t) => `#${t}`).join(" ")}</button>}
      {error && <p className="msg err">{error}</p>}
    </div>
  );
}
