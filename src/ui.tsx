import { useState } from "react";
// Small shared UI helpers: icons, partner ink, dates and plurals.
import type { Lang } from "./text";
import type { State } from "./store";

const LOCALE: Record<Lang, string> = { th: "th-TH", en: "en-US", zh: "zh-CN", ja: "ja-JP" };

/** "a" for the first person, "b" for the second. Each person stamps and writes in their own ink color. */
export const inkOf = (s: State, id: string) => (s.players.findIndex((p) => p.id === id) === 1 ? "b" : "a");

/** Short date + time in the chosen language. */
export const timeAgo = (at: number, lang: Lang) =>
  new Date(at).toLocaleString(LOCALE[lang], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Time of day only, e.g. 14:05. */
export const clock = (at: number, lang: Lang) =>
  new Date(at).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" });

/** "Today", "Yesterday", a weekday this week, or a date: the label above each day of chat. */
export function dayLabel(at: number, lang: Lang, today: string, yesterday: string) {
  const d = new Date(at), now = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86400000);
  if (days === 0) return today;
  if (days === 1) return yesterday;
  if (days > 1 && days < 7) return d.toLocaleDateString(LOCALE[lang], { weekday: "long" });
  return d.toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}
export const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Postmark date, same in every language: day/month. */
export const pmDate = (at: number) => {
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

/** A stable tilt between -12 and 12 degrees, so a postmark keeps its angle across visits. */
export const tilt = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 25) - 12;
};

/** Pick the "one" text or the "other" text for a count (English needs "1 stamp", not "1 stamps"). */
export const plural = (lang: Lang, n: number, one: string, other: string) =>
  new Intl.PluralRules(LOCALE[lang]).select(n) === "one" ? one : other;

const PATHS = {
  home: <path d="M3 10.5 12 3l9 7.5M5.5 9v11h13V9" />,
  cards: <><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="11" r="4" /><path d="M8 17.5h8" /></>,
  parcel: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  settings: <><path d="M4 7h9M18 7h2M4 17h3M12 17h8" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="9.5" cy="17" r="2.5" /></>,
  chat: <path d="M12 3.5c-4.7 0-8.5 3.3-8.5 7.4 0 2.2 1.1 4.2 2.9 5.5L5.5 20.5l4.3-2.2c.7.2 1.4.2 2.2.2 4.7 0 8.5-3.3 8.5-7.4S16.7 3.5 12 3.5z" />,
  send: <path d="M4 12 20 4l-6.5 16-2.5-6.5zM11 13.5 20 4" />,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8M9 9.5h.01M15 9.5h.01" /></>,
  reply: <path d="M10 8 5 12.5l5 4.5M5 12.5h9a5 5 0 0 1 5 5V19" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  copy: <><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" /><path d="M15.5 8.5V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1h3.5" /></>,
  download: <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.7 7.6-4.4M8.2 13.3l7.6 4.4" /></>,
  upload: <path d="M12 20V9m-5 5 5-5 5 5M5 4h14" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  letter: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6 8.5-6" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.4M12 17h.01" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  rules: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" /></>,
  gift: <><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5.5 12v8h13v-8M12 8v12M12 8c-1.5-3-5-4-5-1.5S12 8 12 8zm0 0c1.5-3 5-4 5-1.5S12 8 12 8z" /></>,
} as const;

export type IconName = keyof typeof PATHS;

/** One line-icon set, same stroke everywhere. Decorative: the text next to it carries the meaning. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

/** Round profile picture: the uploaded photo when there is one, the emoji otherwise. */
export function Ava({ p, ink, size }: { p: { name: string; emoji: string; pic?: string }; ink?: "a" | "b"; size?: "sm" | "lg" }) {
  const [bad, setBad] = useState("");
  const pic = p.pic && p.pic !== bad ? p.pic : "";
  return (
    <span className={`ava${size ? ` ${size}` : ""}${ink ? ` ink-${ink}` : ""}`} aria-hidden="true">
      {pic ? <img src={pic} alt="" onError={() => setBad(pic)} /> : p.emoji}
    </span>
  );
}

/** − 3 + : easier on a phone than typing a number. */
export function Stepper({ value, label, min = 1, max = 20, onChange }: { value: number; label: string; min?: number; max?: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="−1" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label}
        onChange={(e) => { const n = Math.round(Number(e.target.value)); if (e.target.value !== "" && n >= min && n <= max) onChange(n); }}
        onFocus={(e) => e.currentTarget.select()} />
      <button type="button" aria-label="+1" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
