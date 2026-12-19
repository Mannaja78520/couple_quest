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
export type Heart = { id: string; at: number; from: string; to: string; text: string; ack?: boolean; gone?: number }; // ack = the receiver has seen it, gone = taken back (when)
/**
 * One request that the OTHER person has to answer. Nothing is given, spent or used before a "yes".
 * quest = "I finished this quest", give = "here are stamps for you", stamps = "may I have stamps",
 * redeem = "I want this card reward", coupon = "I want to use this coupon".
 */
export type Ask = {
  id: string; at: number; kind: "quest" | "give" | "stamps" | "redeem" | "coupon";
  from: string; to: string; // only "to" may answer
  ref: string;              // quest id, card id or coupon id
  day?: string;             // daily quests: the day it was done, so a late answer still counts
  reward?: string;          // redeem: reward id
  n?: number; text: string; // stamps: how many. text = title or reason shown to both
  state: "wait" | "yes" | "no" | "cancel";
  got?: string[];           // quest: free-text rewards that were given
  ack?: boolean;            // the asker has seen the answer
};
/** url = the Apps Script web app. token = a secret the script learns on first use, so the url alone is not enough. */
export type SheetLink = { url: string; token: string };
export type FeedItem = { id: string; at: number; by: string; emoji: string; text: string };
/** One chat message. sticker = a sticker id (see STICKERS) instead of text. reply = id of the message it answers. re = person id -> emoji. */
export type Msg = {
  id: string; at: number; from: string; text: string; sticker?: string; reply?: string; re?: Record<string, string>;
  hide?: Record<string, number>; // person id -> when they deleted it for themselves only (the other one still sees it)
};

export type Config = { players: Player[]; cards: CardType[]; quests: Quest[]; rules: string[] };
export type State = Config & {
  version: 1; me: string; sheets: Sheet[]; hearts: Heart[]; feed: FeedItem[];
  coupons?: Coupon[]; accounts?: Account[];
  seen?: Record<string, number>; // player id -> last time they looked at the quest page
  asks?: Ask[];
  rev?: Record<string, number>;  // record key -> time of its last change (see merge.ts)
  epoch?: string;                // new after a reset or an import, so other tabs do not mix old data back in
  sheet?: SheetLink;             // the couple's own Google Sheet that keeps a copy of everything (see sheet.ts)
  chat?: Msg[];                  // oldest first
  chatSeen?: Record<string, number>; // player id -> time of the newest message they have seen
  chatCut?: Record<string, number>;  // player id -> they cleared their chat: messages up to this time are gone for them only
  push?: Record<string, string>; // player id -> their secret ntfy topic for closed-app alerts (see notify.ts)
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
    ...c, cards: bothWays(c.cards, {}), version: 1, me: c.players[0]?.id ?? "a", sheets: [], hearts: [], asks: [], epoch: uid(),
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
  return { ...s, players: c.players, cards: bothWays(c.cards, s.rev), rules: c.rules, quests };
}

/**
 * Cards used to go one way only. Each person now has their own copy of every card, so both collect and both give.
 * The copy has a fixed id (card id + "-2"), so two phones make the same card and never two.
 */
export function bothWays(cards: CardType[], rev: State["rev"]): CardType[] {
  const ids = new Set(cards.map((c) => c.id));
  return cards.flatMap((c) => {
    const id = `${c.id}-2`;
    // rev has a time = the copy was made before and then deleted on purpose: leave it deleted
    if (c.id.endsWith("-2") || c.owner === c.giver || ids.has(id) || rev?.[`card:${id}`]) return [c];
    return [c, { ...c, id, owner: c.giver, giver: c.owner, rewards: c.rewards.map((r) => ({ ...r })) }];
  });
}

const OLD_RULE = "ปั๊มแสตมป์ทุกครั้ง ต้องเขียนเหตุผล", NEW_RULE = "ให้แสตมป์ได้ทันที จะเขียนเหตุผลหรือไม่ก็ได้";

/** Bring data from older versions up to date. */
export function fix(s: State): State {
  const old = !s.asks;
  let asks = s.asks ?? [];
  // Older versions marked a quest "waiting" without a request. Make the request, so it can be answered.
  for (const q of s.quests) {
    const day = q.repeat === "daily" ? today() : undefined;
    if (questToday(q) !== "waiting" || asks.some((a) => a.kind === "quest" && a.ref === q.id && a.state === "wait")) continue;
    const to = approver(s, q);
    if (to) asks = [{ id: `old-${q.id}${day ?? ""}`, at: Date.now(), kind: "quest", from: q.doer, to, ref: q.id, day, text: q.title, state: "wait" }, ...asks];
  }
  const cards = bothWays(s.cards, s.rev);
  const rules = s.rules.map((r) => (r === OLD_RULE ? NEW_RULE : r)); // stamps no longer need a reason
  return {
    ...s, asks, cards, rules, sheets: packAll(cards, s.sheets), epoch: s.epoch ?? uid(), rev: s.rev ?? {},
    hearts: old ? s.hearts.map((h) => ({ ...h, ack: true })) : s.hearts,
  };
}

export function load(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as State;
    return s && s.version === 1 ? fix(s) : null;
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

const byTime = (a: Stamp, b: Stamp) => a.at - b.at || (a.id < b.id ? -1 : 1);

/** Lay stamps out on sheets, oldest first. Same stamps always give the same sheets, on every phone. */
export function pack(card: CardType, stamps: Stamp[]): Sheet[] {
  const list = [...stamps].sort(byTime);
  const size = Math.max(1, card.slots);
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => ({
    id: `${card.id}:${i}`, cardId: card.id, stamps: list.slice(i * size, (i + 1) * size),
  }));
}
export const packAll = (cards: CardType[], sheets: Sheet[]) =>
  cards.flatMap((c) => pack(c, sheets.filter((x) => x.cardId === c.id).flatMap((x) => x.stamps)));

const stampsOf = (s: State, cardId: string) => sheetsOf(s, cardId).flatMap((x) => x.stamps);
const withStamps = (s: State, card: CardType, stamps: Stamp[]): State =>
  ({ ...s, sheets: [...s.sheets.filter((x) => x.cardId !== card.id), ...pack(card, stamps)] });

/** base = start of the stamp ids. The same answer on two phones then makes the same stamps, not double. */
function addStamps(s: State, card: CardType, count: number, reason: string, by: string, base: string): State {
  const have = stampsOf(s, card.id);
  const at = Date.now();
  const add = Array.from({ length: count }, (_, i): Stamp => ({ id: `${base}~${card.id}~${i}`, at: at + i, by, reason }))
    .filter((x) => !have.some((h) => h.id === x.id));
  return { ...withStamps(s, card, [...have, ...add]), feed: log(s, card.emoji, `stamp|${card.title}|${count}|${reason}`) };
}

/** The giver gives stamps at once. No answer needed, no reason needed. */
export function giveStamps(s: State, card: CardType, n: number, reason: string): State {
  if (n < 1 || s.me !== cardGiver(s, card)) return s;
  return addStamps(s, card, Math.min(n, 999), reason, s.me, uid());
}

/** Either person on the card takes away the newest stamps. */
export function takeStamps(s: State, card: CardType, n: number): State {
  if (n < 1 || (s.me !== card.owner && s.me !== cardGiver(s, card))) return s;
  const list = stampsOf(s, card.id).sort(byTime);
  const out = withStamps(s, card, list.slice(0, Math.max(0, list.length - n)));
  return { ...out, feed: log(s, "➖", `unstamp|${card.title}|${Math.min(n, list.length)}`) };
}

export function removeStamp(s: State, cardId: string, stampId: string): State {
  const card = s.cards.find((c) => c.id === cardId);
  return card ? withStamps(s, card, stampsOf(s, cardId).filter((x) => x.id !== stampId)) : s;
}

function redeem(s: State, card: CardType, r: Reward): State {
  const cost = r.spend ? r.need * (r.unit === "sheets" ? card.slots : 1) : 0;
  return { ...withStamps(s, card, stampsOf(s, card.id).sort(byTime).slice(cost)), feed: log(s, r.emoji, `redeem|${card.title}|${r.name}`) };
}

/* ---------- requests: one person asks, the other one answers ---------- */

const otherThan = (s: State, id: string) => s.players.find((p) => p.id !== id)?.id;
const real = (s: State, id: string) => s.players.some((p) => p.id === id);

/** Who answers when the doer says "done". Never the doer. */
export const approver = (s: State, q: Quest) => (q.giver !== q.doer && real(s, q.giver) ? q.giver : otherThan(s, q.doer));
/** Who answers for this card. Never the owner. */
export const cardGiver = (s: State, c: CardType) => (c.giver !== c.owner && real(s, c.giver) ? c.giver : otherThan(s, c.owner));

export const asksFor = (s: State, me: string) => (s.asks ?? []).filter((a) => a.state === "wait" && a.to === me);
export const asksBy = (s: State, me: string) => (s.asks ?? []).filter((a) => a.state === "wait" && a.from === me);

function addAsk(s: State, a: Omit<Ask, "id" | "at" | "from" | "to" | "state">, to: string | undefined, emoji: string, note: string): State {
  if (!to || to === s.me || !real(s, s.me)) return s;
  const same = asksBy(s, s.me).some((x) => x.kind === a.kind && x.ref === a.ref && x.day === a.day && x.reward === a.reward);
  if (same && a.kind !== "give") return s; // already asked: wait for the answer
  const ask: Ask = { ...a, id: uid(), at: Date.now(), from: s.me, to, state: "wait" };
  return { ...s, asks: trimAsks([ask, ...(s.asks ?? [])]), feed: log(s, emoji, note) };
}
/** Keep every open request, and the newest 150 answered ones. */
const trimAsks = (list: Ask[]) => { let n = 0; return list.filter((a) => a.state === "wait" || (a.state !== "cancel" && !a.ack) || n++ < 150); };

const setQuest = (s: State, id: string, day: string | undefined, st: "open" | "waiting" | "done"): State => ({
  ...s, quests: s.quests.map((x) => (x.id !== id ? x : day ? { ...x, days: { ...(x.days ?? {}), [day]: st } as Quest["days"] } : { ...x, status: st })),
});

/** The doer says "done". The other person has to confirm. */
export function sendQuest(s: State, id: string): State {
  const q = s.quests.find((x) => x.id === id);
  if (!q || s.me !== q.doer || questToday(q) !== "open") return s;
  const day = q.repeat === "daily" ? today() : undefined;
  const out = addAsk(s, { kind: "quest", ref: q.id, day, text: q.title }, approver(s, q), q.emoji, `quest-sent|${q.title}`);
  return out === s ? s : setQuest(out, q.id, day, "waiting");
}

/** The card giver offers stamps (the owner accepts), or the owner asks for stamps (the giver accepts). */
export function askStamps(s: State, card: CardType, n: number, reason: string): State {
  const giver = cardGiver(s, card);
  if (n < 1 || (s.me !== giver && s.me !== card.owner)) return s;
  const give = s.me === giver;
  return addAsk(s, { kind: give ? "give" : "stamps", ref: card.id, n, text: reason }, give ? card.owner : giver,
    card.emoji, `${give ? "ask-give" : "ask-stamps"}|${card.title}|${n}`);
}

export function askRedeem(s: State, card: CardType, r: Reward): State {
  if (s.me !== card.owner || !canRedeem(s, card, r)) return s;
  return addAsk(s, { kind: "redeem", ref: card.id, reward: r.id, text: r.name }, cardGiver(s, card), r.emoji, `ask-redeem|${card.title}|${r.name}`);
}

export function askCoupon(s: State, id: string): State {
  const c = s.coupons?.find((x) => x.id === id);
  if (!c || c.used || c.owner !== s.me) return s;
  const to = c.from !== c.owner && real(s, c.from) ? c.from : otherThan(s, c.owner);
  return addAsk(s, { kind: "coupon", ref: c.id, text: c.text }, to, "🎟️", `ask-coupon|${c.text}`);
}

const endAsk = (s: State, id: string, patch: Partial<Ask>): State =>
  ({ ...s, asks: trimAsks((s.asks ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a))) });

/** The asker takes the request back. */
export function cancelAsk(s: State, id: string): State {
  const a = s.asks?.find((x) => x.id === id);
  if (!a || a.state !== "wait" || a.from !== s.me) return s;
  const out = endAsk(s, id, { state: "cancel" });
  return a.kind === "quest" ? setQuest(out, a.ref, a.day, "open") : out;
}

/** True when a "yes" would still work (the quest exists, enough stamps are left...). */
export function askValid(s: State, a: Ask): boolean {
  if (a.kind === "quest") return s.quests.some((q) => q.id === a.ref);
  if (a.kind === "coupon") return (s.coupons ?? []).some((c) => c.id === a.ref && !c.used);
  const card = s.cards.find((c) => c.id === a.ref);
  if (!card) return false;
  if (a.kind !== "redeem") return true;
  const r = card.rewards.find((x) => x.id === a.reward);
  return !!r && canRedeem(s, card, r);
}

/** Answer a request. Only the person it was sent to can, and only once. This is the only way to pay out. */
export function answerAsk(s: State, id: string, yes: boolean): State {
  const a = s.asks?.find((x) => x.id === id);
  if (!a || a.state !== "wait" || a.to !== s.me) return s;
  if (!yes || !askValid(s, a)) {
    const out = endAsk({ ...s, feed: log(s, "↩️", `ask-no|${a.text}`) }, id, { state: "no" });
    return a.kind === "quest" ? setQuest(out, a.ref, a.day, "open") : out;
  }
  const card = s.cards.find((c) => c.id === a.ref);
  if (a.kind === "quest") {
    const q = s.quests.find((x) => x.id === a.ref)!;
    const got = questRewards(q).flatMap((r) => (r.kind === "gift" && r.text.trim() ? [r.text.trim()] : []));
    const out = setQuest({ ...s, feed: log(s, "🏆", `quest-done|${q.title}`) }, q.id, a.day, "done");
    return endAsk(giveRewards(out, q, a), id, { state: "yes", got });
  }
  if (a.kind === "coupon") {
    const out = { ...s, coupons: s.coupons!.map((c) => (c.id === a.ref ? { ...c, used: Date.now() } : c)), feed: log(s, "🎟️", `coupon|${a.text}`) };
    return endAsk(out, id, { state: "yes" });
  }
  if (a.kind === "redeem") return endAsk(redeem(s, card!, card!.rewards.find((r) => r.id === a.reward)!), id, { state: "yes" });
  return endAsk(addStamps(s, card!, a.n ?? 1, a.text, a.kind === "give" ? a.from : a.to, a.id), id, { state: "yes" });
}

/** News for this person: answers to their requests and hearts they have not seen yet. */
export function news(s: State, me: string) {
  return {
    answers: (s.asks ?? []).filter((a) => a.from === me && !a.ack && (a.state === "yes" || a.state === "no")),
    hearts: s.hearts.filter((h) => h.to === me && h.from !== me && !h.ack && !h.gone),
  };
}
export function ackNews(s: State, me: string): State {
  const { answers, hearts } = news(s, me);
  if (!answers.length && !hearts.length) return s;
  const A = new Set(answers.map((x) => x.id)), H = new Set(hearts.map((x) => x.id));
  return {
    ...s, asks: s.asks?.map((a) => (A.has(a.id) ? { ...a, ack: true } : a)),
    hearts: s.hearts.map((h) => (H.has(h.id) ? { ...h, ack: true } : h)),
  };
}

export function upsertQuest(s: State, q: Quest): State {
  const exists = s.quests.some((x) => x.id === q.id);
  return exists
    // Progress is not part of the form: keep the live one, the other person may have pressed "done" meanwhile.
    ? { ...s, quests: s.quests.map((x) => (x.id === q.id ? { ...q, status: x.status, days: x.days } : x)) }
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

function giveRewards(s: State, q: Quest, a: Ask): State {
  let out = s;
  questRewards(q).forEach((r, i) => {
    const base = `${a.id}~${i}`;
    if (r.kind === "stamps") {
      const card = out.cards.find((c) => c.id === r.cardId);
      if (card && r.n > 0) out = addStamps(out, card, r.n, q.title, a.to, base);
    } else if (r.kind === "hearts") {
      const n = Math.max(0, Math.min(20, r.n));
      // Already "seen": the answer pop-up tells about them.
      const hs: Heart[] = Array.from({ length: n }, (_, k) => ({ id: `${base}~${k}`, at: Date.now(), from: a.to, to: a.from, text: q.title, ack: true }));
      out = { ...out, hearts: [...hs, ...out.hearts].slice(0, 500) };
    } else if (r.kind === "coupon" && r.text.trim()) {
      const c: Coupon = { id: base, at: Date.now(), owner: a.from, from: a.to, text: r.text.trim() };
      out = { ...out, coupons: [c, ...(out.coupons ?? [])] };
    }
  });
  return out;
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

export const deleteQuest = (s: State, id: string): State => ({
  ...s, quests: s.quests.filter((q) => q.id !== id), asks: s.asks?.filter((a) => !(a.kind === "quest" && a.ref === id && a.state === "wait")),
});

export function sendHeart(s: State, to: string, text: string, n = 1): State {
  const at = Date.now(), base = uid();
  const hs: Heart[] = Array.from({ length: Math.max(1, Math.min(n, 99)) }, (_, k) => ({ id: k ? `${base}~${k}` : base, at: at + k, from: s.me, to, text }));
  return { ...s, hearts: [...hs.reverse(), ...s.hearts].slice(0, 500), feed: log(s, "💌", `heart|${text}`) };
}

export const liveHearts = (s: State) => s.hearts.filter((h) => !h.gone);

/** Take back the newest n hearts that this person has. Either person may do it. */
export function takeHearts(s: State, who: string, n: number): State {
  const ids = new Set(liveHearts(s).filter((h) => h.to === who).slice(0, Math.max(0, n)).map((h) => h.id));
  if (!ids.size) return s;
  const now = Date.now();
  return { ...s, hearts: s.hearts.map((h) => (ids.has(h.id) ? { ...h, gone: now, ack: true } : h)), feed: log(s, "➖", `unheart|${ids.size}`) };
}

export function upsertCard(s: State, c: CardType): State {
  const exists = s.cards.some((x) => x.id === c.id);
  const cards = exists ? s.cards.map((x) => (x.id === c.id ? c : x)) : [...s.cards, c];
  return { ...s, cards, sheets: packAll(cards, s.sheets) }; // the number of slots may have changed
}

export const deleteCard = (s: State, id: string): State => ({
  ...s, cards: s.cards.filter((c) => c.id !== id), sheets: s.sheets.filter((x) => x.cardId !== id),
  asks: s.asks?.filter((a) => !(a.ref === id && a.state === "wait")),
});

/* ---------- backup / move to another phone ---------- */

export const exportCode = (s: State) => btoa(unescape(encodeURIComponent(JSON.stringify(s))));

export function importCode(code: string): State | null {
  try {
    const txt = code.trim().startsWith("{") ? code : decodeURIComponent(escape(atob(code.trim())));
    const s = JSON.parse(txt) as State;
    return s && s.version === 1 && Array.isArray(s.cards) ? { ...fix(s), epoch: uid(), rev: {} } : null;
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

/* ---------- chat ---------- */

/** Stickers are big emoji, so nothing has to be downloaded. The id is kept, so the picture can change later. */
export const STICKERS: Record<string, string> = {
  shy: "🥺👉👈", love: "🫶", kiss: "😘💕", hug: "🤗", miss: "🥹💭", sleep: "😴💤", hungry: "🍜❓", yay: "🎉",
  flower: "💐", angry: "😤", hide: "🙈", morning: "☀️☕", night: "🌙✨", sorry: "🙏🥺", proud: "👏✨", us: "🐱💗🐶",
};
export const REACTIONS = ["❤️", "😂", "😮", "😢", "😡", "👍"];
export const CHAT_MAX = 300, MSG_MAX = 1000;

export const chatOf = (s: State) => s.chat ?? [];
export const msgText = (m: Msg) => (m.sticker ? STICKERS[m.sticker] ?? "🙂" : m.text);

/** The chat as this person sees it: without what they deleted for themselves. */
export const chatFor = (s: State, me: string) => {
  const cut = s.chatCut?.[me] ?? 0;
  return chatOf(s).filter((m) => m.at > cut && !m.hide?.[me]);
};

/** Messages from the other person that this person has not seen yet. */
export const unreadChat = (s: State, me: string) => {
  const seen = s.chatSeen?.[me] ?? 0;
  return chatFor(s, me).filter((m) => m.from !== me && m.at > seen);
};

export function sendMsg(s: State, text: string, sticker?: string, reply?: string): State {
  const body = text.trim().slice(0, MSG_MAX);
  if (!body && !sticker) return s;
  const last = chatOf(s).reduce((t, m) => Math.max(t, m.at), 0);
  const m: Msg = { id: uid(), at: Math.max(Date.now(), last + 1), from: s.me, text: sticker ? "" : body, sticker, reply };
  return { ...s, chat: [...chatOf(s), m].slice(-CHAT_MAX), chatSeen: { ...(s.chatSeen ?? {}), [s.me]: m.at } };
}

/** Take back one of my own messages. It goes away on both phones. */
export const unsendMsg = (s: State, id: string): State =>
  ({ ...s, chat: chatOf(s).filter((m) => !(m.id === id && m.from === s.me)) });

/** Tap the same emoji again to take it off. */
export function reactMsg(s: State, id: string, emoji: string): State {
  return {
    ...s, chat: chatOf(s).map((m) => {
      if (m.id !== id) return m;
      const re = { ...(m.re ?? {}) };
      if (re[s.me] === emoji) delete re[s.me]; else re[s.me] = emoji;
      return { ...m, re };
    }),
  };
}

/** Delete one message for me only. The other person still sees it. */
export const hideMsg = (s: State, id: string): State =>
  ({ ...s, chat: chatOf(s).map((m) => (m.id === id ? { ...m, hide: { ...(m.hide ?? {}), [s.me]: Date.now() } } : m)) });

/** Empty the chat for me only. The other person still sees every message. */
export function clearChat(s: State): State {
  const newest = chatOf(s).reduce((t, m) => Math.max(t, m.at), 0);
  return { ...s, chatCut: { ...(s.chatCut ?? {}), [s.me]: newest } };
}

export function seeChat(s: State, me: string): State {
  const newest = chatOf(s).reduce((t, m) => Math.max(t, m.at), 0);
  return newest > (s.chatSeen?.[me] ?? 0) ? { ...s, chatSeen: { ...(s.chatSeen ?? {}), [me]: newest } } : s;
}

/** Turn closed-app alerts on (a topic) or off (null) for one person. */
export function setPush(s: State, id: string, topic: string | null): State {
  const push = { ...(s.push ?? {}) };
  if (topic) push[id] = topic; else delete push[id];
  return { ...s, push };
}
