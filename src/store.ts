// All app data and every action that changes it.
// Default content comes from public/data/couple.json (edit that file, no code needed).
// What the couple does in the app (stamps, quests, hearts) is saved in this browser.

export type Player = { id: string; name: string; emoji: string };
export type Reward = {
  id: string; emoji: string; name: string;
  need: number;               // how many stamps (or full sheets) it costs
  unit: "stamps" | "sheets";  // "sheets" = whole full cards
  spend: boolean;             // true = stamps are used up when redeemed
};
export type CardType = {
  id: string; title: string; emoji: string; owner: string; giver: string;
  slots: number; color: string; howToEarn: string; rewards: Reward[];
};
export type Stamp = { id: string; at: number; by: string; reason: string };
export type Sheet = { id: string; cardId: string; stamps: Stamp[] };
export type Quest = {
  id: string; emoji: string; title: string; detail: string;
  doer: string; giver: string; repeat: "once" | "daily";
  rewardText: string; stamps: number; cardId: string;
  status?: "open" | "waiting" | "done";      // once-quests
  days?: Record<string, "waiting" | "done">; // daily quests, key = YYYY-MM-DD
  createdAt?: number;
};
export type Heart = { id: string; at: number; from: string; to: string; text: string };
export type FeedItem = { id: string; at: number; by: string; emoji: string; text: string };

export type Config = { players: Player[]; cards: CardType[]; quests: Quest[]; rules: string[] };
export type State = Config & {
  version: 1; me: string; sheets: Sheet[]; hearts: Heart[]; feed: FeedItem[];
};

const KEY = "couple-quest-v1";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function fetchConfig(): Promise<Config> {
  const res = await fetch(`./data/couple.json?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const c = await res.json();
  return { players: c.players ?? [], cards: c.cards ?? [], quests: c.quests ?? [], rules: c.rules ?? [] };
}

export function fromConfig(c: Config): State {
  return {
    ...c, version: 1, me: c.players[0]?.id ?? "a", sheets: [], hearts: [],
    feed: [{ id: uid(), at: Date.now(), by: "", emoji: "✨", text: "start" }],
  };
}

/** Take names, cards, rules and new quests from the file; keep every stamp, heart and quest progress. */
export function mergeConfig(s: State, c: Config): State {
  const old = new Map(s.quests.map((q) => [q.id, q]));
  const fileIds = new Set(c.quests.map((q) => q.id));
  const quests = [
    ...c.quests.map((q) => ({ ...q, status: old.get(q.id)?.status, days: old.get(q.id)?.days })),
    ...s.quests.filter((q) => !fileIds.has(q.id)),
  ];
  return { ...s, players: c.players, cards: c.cards, rules: c.rules, quests };
}

export function load(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as State;
    return s && s.version === 1 ? s : null;
  } catch { return null; }
}

export function save(s: State): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}

export function clearSaved() {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

/* ---------- reading helpers ---------- */

export const player = (s: State, id: string) =>
  s.players.find((p) => p.id === id) ?? { id, name: "?", emoji: "🙂" };

export const sheetsOf = (s: State, cardId: string) => s.sheets.filter((x) => x.cardId === cardId);

/** Every card shows its sheets; the last one is where new stamps go. Always at least one (maybe empty). */
export function cardSheets(s: State, card: CardType): Sheet[] {
  const list = sheetsOf(s, card.id);
  return list.length ? list : [{ id: "new", cardId: card.id, stamps: [] }];
}

export function canRedeem(s: State, card: CardType, r: Reward): boolean {
  const list = sheetsOf(s, card.id);
  if (r.unit === "sheets") return list.filter((x) => x.stamps.length >= card.slots).length >= r.need;
  return list.some((x) => x.stamps.length >= r.need);
}

export const totalStamps = (s: State, cardId: string) =>
  sheetsOf(s, cardId).reduce((n, x) => n + x.stamps.length, 0);

export function questToday(q: Quest): "open" | "waiting" | "done" {
  if (q.repeat === "daily") return q.days?.[today()] ?? "open";
  return q.status ?? "open";
}

/* ---------- actions (each returns a new State) ---------- */

const log = (s: State, emoji: string, text: string): FeedItem[] =>
  [{ id: uid(), at: Date.now(), by: s.me, emoji, text }, ...s.feed].slice(0, 300);

export function addStamps(s: State, card: CardType, count: number, reason: string): State {
  let sheets = [...s.sheets];
  for (let i = 0; i < count; i++) {
    const mine = sheets.filter((x) => x.cardId === card.id);
    let target = mine.find((x) => x.stamps.length < card.slots);
    if (!target) {
      target = { id: uid(), cardId: card.id, stamps: [] };
      sheets = [...sheets, target];
    }
    const stamp: Stamp = { id: uid(), at: Date.now(), by: s.me, reason };
    sheets = sheets.map((x) => (x.id === target!.id ? { ...x, stamps: [...x.stamps, stamp] } : x));
  }
  return { ...s, sheets, feed: log(s, card.emoji, `stamp|${card.title}|${count}|${reason}`) };
}

export function removeStamp(s: State, sheetId: string, stampId: string): State {
  const sheets = s.sheets
    .map((x) => (x.id === sheetId ? { ...x, stamps: x.stamps.filter((t) => t.id !== stampId) } : x))
    .filter((x) => x.stamps.length > 0);
  return { ...s, sheets };
}

export function redeem(s: State, card: CardType, r: Reward): State {
  let sheets = [...s.sheets];
  if (r.spend) {
    if (r.unit === "sheets") {
      const full = sheets.filter((x) => x.cardId === card.id && x.stamps.length >= card.slots).slice(0, r.need);
      const drop = new Set(full.map((x) => x.id));
      sheets = sheets.filter((x) => !drop.has(x.id));
    } else {
      // Use the first sheet that has enough; keep newer sheets untouched.
      const src = sheets.find((x) => x.cardId === card.id && x.stamps.length >= r.need);
      if (!src) return s;
      sheets = sheets
        .map((x) => (x.id === src.id ? { ...x, stamps: x.stamps.slice(r.need) } : x))
        .filter((x) => x.stamps.length > 0);
    }
  }
  return { ...s, sheets, feed: log(s, r.emoji, `redeem|${card.title}|${r.name}`) };
}

export function setQuestState(s: State, q: Quest, next: "open" | "waiting" | "done"): State {
  const quests = s.quests.map((x) => {
    if (x.id !== q.id) return x;
    if (x.repeat === "daily") return { ...x, days: { ...(x.days ?? {}), [today()]: next } as Quest["days"] };
    return { ...x, status: next };
  });
  let out: State = { ...s, quests };
  if (next === "waiting") out = { ...out, feed: log(s, q.emoji, `quest-sent|${q.title}`) };
  if (next === "done") {
    out = { ...out, feed: log(s, "🏆", `quest-done|${q.title}`) };
    const card = s.cards.find((c) => c.id === q.cardId);
    if (card && q.stamps > 0) out = addStamps(out, card, q.stamps, q.title);
  }
  return out;
}

export function upsertQuest(s: State, q: Quest): State {
  const exists = s.quests.some((x) => x.id === q.id);
  return exists
    ? { ...s, quests: s.quests.map((x) => (x.id === q.id ? q : x)) }
    : { ...s, quests: [{ ...q, createdAt: Date.now() }, ...s.quests], feed: log(s, "📜", `quest-new|${q.title}`) };
}

export const deleteQuest = (s: State, id: string): State => ({ ...s, quests: s.quests.filter((q) => q.id !== id) });

export function sendHeart(s: State, to: string, text: string): State {
  const h: Heart = { id: uid(), at: Date.now(), from: s.me, to, text };
  return { ...s, hearts: [h, ...s.hearts].slice(0, 500), feed: log(s, "💌", `heart|${text}`) };
}

export function upsertCard(s: State, c: CardType): State {
  const exists = s.cards.some((x) => x.id === c.id);
  return { ...s, cards: exists ? s.cards.map((x) => (x.id === c.id ? c : x)) : [...s.cards, c] };
}

export const deleteCard = (s: State, id: string): State => ({
  ...s, cards: s.cards.filter((c) => c.id !== id), sheets: s.sheets.filter((x) => x.cardId !== id),
});

/* ---------- backup / move to another phone ---------- */

export const exportCode = (s: State) => btoa(unescape(encodeURIComponent(JSON.stringify(s))));

export function importCode(code: string): State | null {
  try {
    const txt = code.trim().startsWith("{") ? code : decodeURIComponent(escape(atob(code.trim())));
    const s = JSON.parse(txt) as State;
    return s && s.version === 1 && Array.isArray(s.cards) ? s : null;
  } catch { return null; }
}
