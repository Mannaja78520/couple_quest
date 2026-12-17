// All app data and every action that changes it.
// Default content comes from public/data/couple.json (edit that file, no code needed).
// What the couple does in the app (stamps, quests, hearts) is saved in this browser.

export type Player = { id: string; name: string; emoji: string; pic?: string }; // pic = small uploaded photo (data URL)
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
  by?: string;              // who made it (for "new quest" alerts)
  urgent?: boolean;         // urgent quests go first, in red
  rewards?: QuestReward[];  // new style: many rewards. Old quests use stamps/cardId/rewardText.
};
/** What finishing a quest gives. A quest can have several. */
export type QuestReward =
  | { kind: "stamps"; cardId: string; n: number } // stamps on a card
  | { kind: "hearts"; n: number }                 // hearts from the giver
  | { kind: "coupon"; text: string }              // a coupon kept to use later, e.g. "15 min massage"
  | { kind: "gift"; text: string };               // anything else, written freely
export type Coupon = { id: string; at: number; owner: string; from: string; text: string; used?: number };
/** Log-in for one person (id = player id) or the admin (id = "admin"). Only a salted hash is kept. */
export type Account = {
  id: string; user: string; salt: string; hash: string; mustChange?: boolean;
  email?: string; // for the "send by email" button. Kept only in this browser, never in the repo.
};
export type Heart = { id: string; at: number; from: string; to: string; text: string };
export type FeedItem = { id: string; at: number; by: string; emoji: string; text: string };

export type Config = { players: Player[]; cards: CardType[]; quests: Quest[]; rules: string[] };
export type State = Config & {
  version: 1; me: string; sheets: Sheet[]; hearts: Heart[]; feed: FeedItem[];
  coupons?: Coupon[]; accounts?: Account[];
  seen?: Record<string, number>; // player id -> last time they looked at the quest page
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
    out = giveRewards(out, q);
  }
  return out;
}

export function upsertQuest(s: State, q: Quest): State {
  const exists = s.quests.some((x) => x.id === q.id);
  return exists
    ? { ...s, quests: s.quests.map((x) => (x.id === q.id ? q : x)) }
    : {
      ...s, quests: [{ ...q, by: s.me, createdAt: Date.now() }, ...s.quests],
      feed: log(s, q.urgent ? "🚨" : "📜", `quest-new|${q.title}`),
    };
}

/** Rewards of a quest. Old quests (stamps + cardId + rewardText) are read as the new list. */
export function questRewards(q: Quest): QuestReward[] {
  if (q.rewards) return q.rewards;
  const out: QuestReward[] = [];
  if (q.cardId && q.stamps > 0) out.push({ kind: "stamps", cardId: q.cardId, n: q.stamps });
  if (q.rewardText) out.push({ kind: "gift", text: q.rewardText });
  return out;
}

function giveRewards(s: State, q: Quest): State {
  let out = s;
  for (const r of questRewards(q)) {
    if (r.kind === "stamps") {
      const card = out.cards.find((c) => c.id === r.cardId);
      if (card && r.n > 0) out = addStamps(out, card, r.n, q.title);
    } else if (r.kind === "hearts") {
      const n = Math.max(0, Math.min(20, r.n));
      const hs: Heart[] = Array.from({ length: n }, () => ({ id: uid(), at: Date.now(), from: q.giver, to: q.doer, text: q.title }));
      out = { ...out, hearts: [...hs, ...out.hearts].slice(0, 500) };
    } else if (r.kind === "coupon" && r.text.trim()) {
      const c: Coupon = { id: uid(), at: Date.now(), owner: q.doer, from: q.giver, text: r.text.trim() };
      out = { ...out, coupons: [c, ...(out.coupons ?? [])] };
    }
  }
  return out;
}

export function useCoupon(s: State, id: string): State {
  const c = s.coupons?.find((x) => x.id === id);
  if (!c) return s;
  return {
    ...s, coupons: s.coupons!.map((x) => (x.id === id ? { ...x, used: Date.now() } : x)),
    feed: log(s, "🎟️", `coupon|${c.text}`),
  };
}

/** Quests someone else made that this person has not looked at yet. */
export const unseenQuests = (s: State, me: string) =>
  s.quests.filter((q) => q.by && q.by !== me && (q.createdAt ?? 0) > (s.seen?.[me] ?? 0) && questToday(q) !== "done");

export const markSeen = (s: State, me: string): State => ({ ...s, seen: { ...(s.seen ?? {}), [me]: Date.now() } });

/* ---------- send one quest by link (LINE, email, chat) ---------- */

const b64 = (txt: string) => btoa(unescape(encodeURIComponent(txt))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (code: string) => decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/"))));

/** A link that adds this quest on the other phone. The quest travels in the # part, so no server sees it. */
export function questLink(q: Quest) {
  const { status: _s, days: _d, ...keep } = q;
  return `${location.origin}${location.pathname}#q=${b64(JSON.stringify(keep))}`;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Read a quest from a link. Everything is checked: the link may come from anywhere. */
export function questFromLink(code: string, s: State): Quest | null {
  try {
    const raw = JSON.parse(unb64(code));
    if (!raw || typeof raw !== "object") return null;
    const ids = new Set(s.players.map((p) => p.id));
    const pid = (v: unknown, fallback: string) => (typeof v === "string" && ids.has(v) ? v : fallback);
    const first = s.players[0]?.id ?? "a";
    const rewards: QuestReward[] = (Array.isArray(raw.rewards) ? raw.rewards : []).slice(0, 8).flatMap((r: Record<string, unknown>): QuestReward[] => {
      if (r?.kind === "stamps") return [{ kind: "stamps", cardId: str(r.cardId, 60), n: num(r.n, 0, 20) }];
      if (r?.kind === "hearts") return [{ kind: "hearts", n: num(r.n, 0, 20) }];
      if (r?.kind === "coupon" || r?.kind === "gift") return [{ kind: r.kind, text: str(r.text, 80) }];
      return [];
    });
    const title = str(raw.title, 80).trim();
    if (!title) return null;
    return {
      id: str(raw.id, 40) || uid(), emoji: str(raw.emoji, 8) || "📜", title, detail: str(raw.detail, 300),
      doer: pid(raw.doer, first), giver: pid(raw.giver, first), repeat: raw.repeat === "daily" ? "daily" : "once",
      rewardText: str(raw.rewardText, 80), stamps: num(raw.stamps, 0, 20), cardId: str(raw.cardId, 60),
      urgent: raw.urgent === true, rewards: Array.isArray(raw.rewards) ? rewards : undefined,
      by: pid(raw.by, ""), createdAt: Date.now(),
    };
  } catch { return null; }
}

/** Add a quest that came by link. Same quest twice is ignored. */
export function receiveQuest(s: State, q: Quest): State {
  if (s.quests.some((x) => x.id === q.id)) return s;
  return { ...s, quests: [q, ...s.quests], feed: [{ id: uid(), at: Date.now(), by: q.by ?? "", emoji: q.urgent ? "🚨" : "📜", text: `quest-new|${q.title}` }, ...s.feed].slice(0, 300) };
}

/* ---------- log-in ---------- */
// NOTE: this is a lock for the people who share a phone, not real security.
// Everything is stored in this browser. Anyone who can open the browser tools can read or reset it.

/** Default admin. Not a secret: it is in the public code. The app shows a warning until it is changed (not forced). */
export const DEFAULT_ADMIN = { user: "admin", pass: "admin123" };

async function hashPass(pass: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 100000, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

export type Session = { id: string; admin: boolean; mustChange?: boolean };

export async function logIn(s: State, user: string, pass: string): Promise<Session | null> {
  const u = user.trim().toLowerCase();
  const accounts = s.accounts ?? [];
  const hasAdmin = accounts.some((a) => a.id === "admin" && a.hash !== "");
  if (!hasAdmin && u === DEFAULT_ADMIN.user && pass === DEFAULT_ADMIN.pass) return { id: "admin", admin: true, mustChange: true };
  const a = accounts.find((x) => x.user !== "" && x.hash !== "" && x.user.toLowerCase() === u);
  if (!u || !a || (await hashPass(pass, a.salt)) !== a.hash) return null;
  return { id: a.id, admin: a.id === "admin", mustChange: a.mustChange };
}

/** Set user name + password for a person or the admin. */
export async function setLogin(s: State, id: string, user: string, pass: string, mustChange = false): Promise<State> {
  const salt = uid() + uid();
  const old = (s.accounts ?? []).find((x) => x.id === id);
  const a: Account = { id, user: user.trim(), salt, hash: await hashPass(pass, salt), mustChange: mustChange || undefined, email: old?.email };
  return { ...s, accounts: [...(s.accounts ?? []).filter((x) => x.id !== id), a] };
}

export const userTaken = (s: State, user: string, exceptId: string) =>
  (s.accounts ?? []).some((a) => a.id !== exceptId && a.user !== "" && a.user.toLowerCase() === user.trim().toLowerCase())
  || (exceptId !== "admin" && !hasLogin(s, "admin") && user.trim().toLowerCase() === DEFAULT_ADMIN.user);

export function addPlayer(s: State): State {
  const used = new Set(s.players.map((p) => p.emoji));
  const emoji = ["🐶", "🐱", "🐰", "🐻", "🦊", "🐼", "🐨", "🐹"].find((e) => !used.has(e)) ?? "🙂";
  return { ...s, players: [...s.players, { id: uid(), name: `#${s.players.length + 1}`, emoji }] };
}

export const removePlayer = (s: State, id: string): State => ({
  ...s, players: s.players.filter((p) => p.id !== id), accounts: (s.accounts ?? []).filter((a) => a.id !== id),
});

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

export function setEmail(s: State, id: string, email: string): State {
  const e = email.trim().slice(0, 120) || undefined;
  const list = s.accounts ?? [];
  const has = list.some((a) => a.id === id);
  // A person with no log-in yet still gets a slot for the email. An empty hash never matches a password.
  return { ...s, accounts: has ? list.map((a) => (a.id === id ? { ...a, email: e } : a)) : [...list, { id, user: "", salt: "", hash: "", email: e }] };
}
/** True when this person (or the admin) has a password set. */
export const hasLogin = (s: State, id: string) => (s.accounts ?? []).some((a) => a.id === id && a.hash !== "");
export const emailOf = (s: State, id: string) => (s.accounts ?? []).find((a) => a.id === id)?.email;
