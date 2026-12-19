// Puts the data of two phones (or two tabs) together.
// The state is cut into small records. Each record carries the time of its last change (State.rev).
// Newer record wins. A record with a time but no value was deleted. Hearts and history are only added.
import { packAll, type Account, type Ask, type CardType, type Coupon, type Heart, type Msg, type Player, type Quest, type Stamp, type State } from "./store";

type Records = Map<string, unknown>;

function flatten(s: State): Records {
  const m: Records = new Map();
  for (const q of s.quests) {
    const { status, days, ...base } = q;
    m.set(`q:${q.id}`, base);
    if (status) m.set(`qs:${q.id}`, status);
    for (const [day, v] of Object.entries(days ?? {})) m.set(`qd:${day}:${q.id}`, v);
  }
  for (const x of s.sheets) for (const st of x.stamps) m.set(`st:${st.id}`, { ...st, cardId: x.cardId });
  for (const c of s.coupons ?? []) m.set(`cp:${c.id}`, c);
  for (const a of s.asks ?? []) m.set(`ask:${a.id}`, a);
  for (const { email: _private, ...a } of s.accounts ?? []) m.set(`acc:${a.id}`, a); // email stays on this phone
  for (const c of s.cards) m.set(`card:${c.id}`, c);
  for (const p of s.players) m.set(`pl:${p.id}`, p);
  // Chat: each reaction is its own record, so two people reacting at once both count.
  for (const { re, hide, ...msg } of s.chat ?? []) {
    m.set(`msg:${msg.id}`, msg);
    for (const [who, e] of Object.entries(re ?? {})) m.set(`mre:${msg.id}:${who}`, e);
    for (const [who, at] of Object.entries(hide ?? {})) m.set(`mhide:${msg.id}:${who}`, at);
  }
  for (const [who, at] of Object.entries(s.chatCut ?? {})) m.set(`ccut:${who}`, at);
  for (const [who, at] of Object.entries(s.chatSeen ?? {})) m.set(`cs:${who}`, at);
  for (const [who, topic] of Object.entries(s.push ?? {})) m.set(`push:${who}`, topic);
  m.set("rules", s.rules);
  if (s.sheet) m.set("sheet", s.sheet);
  return m;
}

/** Same text for the same value, whatever the order of the keys. */
export function text(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(text).join()}]`;
  if (v && typeof v === "object") {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}:${text(x)}`).join()}}`;
  }
  return JSON.stringify(v) ?? "";
}

/** Write down what changed between two states, and when. Every change in the app goes through here. */
export function stamp(prev: State, next: State): State {
  if (prev === next) return next;
  const a = flatten(prev), b = flatten(next);
  const old = next.rev ?? {};
  const changed = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k) && text(a.get(k)) !== text(b.get(k)));
  if (!changed.length) return next;
  const at = Math.max(Date.now(), ...Object.values(old).map((x) => x + 1));
  return { ...next, rev: { ...old, ...Object.fromEntries(changed.map((k) => [k, at])) } };
}

/** The phone that makes the pair link wins where neither side has a known change time. */
export const claim = (s: State): State =>
  ({ ...s, rev: { ...Object.fromEntries([...flatten(s).keys()].map((k) => [k, 1])), ...s.rev } });

function union<T extends { id: string; at: number; ack?: boolean; gone?: number }>(a: T[], b: T[], max: number): T[] {
  const have = new Map(a.map((x) => [x.id, x]));
  let changed = false;
  for (const x of b) {
    const mine = have.get(x.id);
    if (!mine) { have.set(x.id, x); changed = true; }
    else if ((x.ack && !mine.ack) || (x.gone && !mine.gone)) {
      have.set(x.id, { ...mine, ack: mine.ack || x.ack, gone: mine.gone || x.gone }); changed = true;
    }
  }
  if (!changed) return a;
  const out = [...have.values()].sort((x, y) => y.at - x.at).slice(0, max);
  return out.length === a.length && out.every((x, i) => x === a[i]) ? a : out;
}

/** Returns "mine" itself when the other side has nothing new. */
export function merge(mine: State, theirs: State): State {
  const a = flatten(mine), b = flatten(theirs);
  const ra = mine.rev ?? {}, rb = theirs.rev ?? {};
  const out: Records = new Map(a);
  const rev = { ...ra };
  let changed = false;
  for (const k of new Set([...b.keys(), ...Object.keys(rb)])) {
    const va = a.get(k), vb = b.get(k), ta = ra[k] ?? 0, tb = rb[k] ?? 0;
    if (tb < ta) continue;
    const same = text(va) === text(vb);
    if (tb === ta && (same || (va !== undefined && text(va) > text(vb)) || vb === undefined)) continue;
    if (tb > 0) rev[k] = tb;
    if (!same) { if (vb === undefined) out.delete(k); else out.set(k, vb); }
    changed = true;
  }
  const hearts = union<Heart>(mine.hearts, theirs.hearts, 500);
  const feed = union(mine.feed, theirs.feed.filter((f) => f.text !== "start"), 300);
  if (!changed) return hearts === mine.hearts && feed === mine.feed ? mine : { ...mine, hearts, feed };
  return { ...rebuild(mine, out), hearts, feed, rev };
}

/** Records back to a state. Things this phone knows keep their place, new ones go to the front (quests) or the end. */
function rebuild(mine: State, m: Records): State {
  const pick = <T,>(kind: string) => {
    const out = new Map<string, T>();
    for (const [k, v] of m) if (k.startsWith(kind)) out.set(k.slice(kind.length), v as T);
    return out;
  };
  const order = <T extends { id: string }>(old: { id: string }[], now: Map<string, T>, front = false): T[] => {
    const known = old.flatMap((x) => now.get(x.id) ?? []);
    const ids = new Set(old.map((x) => x.id));
    const fresh = [...now.values()].filter((x) => !ids.has(x.id));
    return front ? [...fresh, ...known] : [...known, ...fresh];
  };
  const status = pick<Quest["status"]>("qs:");
  const days = new Map<string, NonNullable<Quest["days"]>>();
  for (const [k, v] of pick<"waiting" | "done">("qd:")) {
    const id = k.slice(11); // "YYYY-MM-DD:"
    days.set(id, { ...days.get(id), [k.slice(0, 10)]: v });
  }
  const quests = order<Quest>(mine.quests, pick<Quest>("q:"), true)
    .map((q) => ({ ...q, status: status.get(q.id), days: days.get(q.id) }));
  const cards = order<CardType>(mine.cards, pick<CardType>("card:"));
  const stamps = [...pick<Stamp & { cardId: string }>("st:").values()];
  const sheets = packAll(cards, stamps.map(({ cardId, ...st }) => ({ id: "", cardId, stamps: [st] })));
  const email = new Map((mine.accounts ?? []).map((x) => [x.id, x.email]));
  const newest = (x: { at: number }, y: { at: number }) => y.at - x.at;
  const re = new Map<string, Record<string, string>>();
  for (const [k, e] of pick<string>("mre:")) {
    const i = k.lastIndexOf(":"), id = k.slice(0, i);
    re.set(id, { ...re.get(id), [k.slice(i + 1)]: e });
  }
  const hide = new Map<string, Record<string, number>>();
  for (const [k, at] of pick<number>("mhide:")) {
    const i = k.lastIndexOf(":"), id = k.slice(0, i);
    hide.set(id, { ...hide.get(id), [k.slice(i + 1)]: at });
  }
  const chat = [...pick<Msg>("msg:").values()].sort((x, y) => x.at - y.at).map((x) => ({ ...x, re: re.get(x.id), hide: hide.get(x.id) }));
  return {
    ...mine, quests, cards, sheets,
    players: order<Player>(mine.players, pick<Player>("pl:")),
    rules: (m.get("rules") as string[]) ?? mine.rules,
    sheet: m.get("sheet") as State["sheet"],
    coupons: [...pick<Coupon>("cp:").values()].sort(newest),
    asks: [...pick<Ask>("ask:").values()].sort(newest),
    accounts: order<Account>(mine.accounts ?? [], pick<Account>("acc:")).map((x) => ({ ...x, email: email.get(x.id) })),
    chat, chatSeen: Object.fromEntries(pick<number>("cs:")), chatCut: Object.fromEntries(pick<number>("ccut:")), push: Object.fromEntries(pick<string>("push:")),
  };
}

/** What is sent to the other phone: no emails, no "who am I here", and only recent history (all of it for the Google Sheet). */
export function outgoing(s: State, all = false): State {
  const { seen: _s, epoch: _e, ...rest } = s;
  return {
    ...rest, me: "", hearts: all ? s.hearts : s.hearts.slice(0, 100), feed: all ? s.feed : s.feed.slice(0, 80),
    accounts: s.accounts?.map(({ email: _m, ...a }) => a),
  };
}

/** Quick shape check on data that came from outside. */
export const looksRight = (s: unknown): s is State => {
  const x = s as State;
  return !!x && x.version === 1 && [x.players, x.cards, x.quests, x.sheets, x.hearts, x.feed, x.rules].every(Array.isArray) && x.players.length > 0;
};
