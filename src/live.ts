// Keeps this phone, the other phone and other open tabs in step, and sends device notifications.
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { claim, merge } from "./merge";
import { notify, ntfy, previewOn, PUSH_ON } from "./notify";
import { asksFor, chatFor, load, msgText, news, player, unreadChat, unseenQuests, type State } from "./store";
import { feedText } from "./feed";
import { connect, newPairKey, savedPair, savePair, type Link, type LinkStatus } from "./sync";
import { fmt, type Text } from "./text";

type SetState = Dispatch<SetStateAction<State | null>>;
export type Pair = {
  key: string | null; status: LinkStatus;
  make: () => void; join: (key: string) => void; stop: () => void;
};
const OFF: LinkStatus = { online: false, partnerAt: 0 };

export function usePair(s: State | null, setS: SetState, off: boolean): Pair {
  const [key, setKey] = useState<string | null>(() => (off ? null : savedPair()));
  const [status, setStatus] = useState<LinkStatus>(OFF);
  const link = useRef<Link | null>(null);
  const ready = !!s;

  useEffect(() => {
    if (!key || !ready || off) return;
    const l = connect(key, (theirs) => setS((cur) => (cur ? merge(cur, theirs) : cur)), setStatus);
    link.current = l;
    return () => { l.close(); link.current = null; setStatus(OFF); };
  }, [key, ready, off, setS]);
  useEffect(() => { if (s) link.current?.send(s); }, [s, key, ready]);

  // Another tab of this browser changed something.
  useEffect(() => {
    if (off) return;
    const on = () => {
      setKey(savedPair());
      const other = load();
      if (other) setS((cur) => (!cur ? other : cur.epoch !== other.epoch ? { ...other, me: cur.me } : merge(cur, other)));
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [off, setS]);

  const use = useCallback((k: string | null) => { savePair(k); setKey(k); }, []);
  return {
    key, status,
    make: useCallback(() => { setS((cur) => (cur ? claim(cur) : cur)); use(newPairKey()); }, [setS, use]),
    join: use,
    stop: useCallback(() => use(null), [use]),
  };
}

/** Feed kinds that get a notification of their own here. Hearts, requests and quests are told from their own records. */
const FEED_NOTE: Record<string, keyof Text> = {
  stamp: "nPrivPoints", unstamp: "nPrivPoints", unheart: "nPrivPoints", redeem: "nPrivNews", coupon: "nPrivNews", "quest-done": "nPrivNews",
};

type Note = { id: string; title: string; body: string; hide: keyof Text; who: string };

/** Everything new for person "me" that the other person did, as notification texts. */
function notesFor(s: State, me: string, t: Text): Note[] {
  const name = (id: string) => player(s, id).name;
  const { answers, hearts } = news(s, me);
  const heartGroups = new Map<string, { n: number; from: string; text: string }>();
  for (const h of hearts) {
    const g = h.id.split("~")[0], x = heartGroups.get(g);
    heartGroups.set(g, { n: (x?.n ?? 0) + 1, from: h.from, text: h.text });
  }
  const mine = chatFor(s, me).filter((m) => m.from === me);
  const all: Note[] = [
    ...asksFor(s, me).map((a) => ({
      id: `a${a.id}`, body: a.text, hide: "nPrivAsk" as const, who: a.from,
      title: fmt({ quest: t.askQuest, give: t.askGive, stamps: t.askStamps, redeem: t.askRedeem, coupon: t.askCoupon }[a.kind], { from: name(a.from), n: a.n ?? 1 }),
    })),
    ...answers.map((a) => ({ id: `r${a.id}`, body: a.text, hide: "nPrivAnswer" as const, who: a.to, title: fmt(a.state === "yes" ? t.noteYes : t.noteNo, { name: name(a.to) }) })),
    ...[...heartGroups].map(([g, h]) => ({ id: `h${g}`, body: h.text, hide: "nPrivHeart" as const, who: h.from, title: `💗 ${fmt(t.gainHearts, { name: name(h.from), n: h.n })}` })),
    ...unreadChat(s, me).slice(-5).map((m) => ({ id: `m${m.id}`, body: msgText(m), hide: "nPrivMsg" as const, who: m.from, title: `💬 ${name(m.from)}` })),
    ...mine.flatMap((m) => Object.entries(m.re ?? {}).filter(([who]) => who !== me).map(([who, e]) => ({
      id: `e${m.id}${who}${e}`, body: msgText(m), hide: "nPrivReact" as const, who, title: fmt(t.nReact, { name: name(who), e }),
    }))),
    ...unseenQuests(s, me).map((q) => ({
      id: `q${q.id}`, body: q.title, hide: (q.urgent ? "nPrivUrgent" : "nPrivQuest") as keyof Text, who: q.by ?? "",
      title: fmt(q.urgent ? t.nUrgent : t.newFrom, { name: name(q.by ?? "") }),
    })),
    ...s.feed.slice(0, 20).filter((f) => f.by && f.by !== me && FEED_NOTE[f.text.split("|")[0]]).map((f) => ({
      id: `f${f.id}`, body: "", hide: FEED_NOTE[f.text.split("|")[0]], who: f.by, title: `${f.emoji} ${feedText(t, s, f)}`,
    })),
  ];
  const reply = all.some((x) => x.id[0] === "r");
  return reply ? all.filter((x) => x.id[0] !== "h") : all; // hearts that come with a quest answer are one event
}

/** Only "who did what kind of thing", never what was written. */
const hidden = (s: State, t: Text, x: Note) => fmt(t[x.hide] as string, { name: player(s, x.who).name });

/** Remembers which notes were already known, so only new ones are sent. The first look only learns. */
function useFresh() {
  const known = useRef<{ key: string; ids: Set<string> } | null>(null);
  return (key: string, all: Note[]) => {
    const old = known.current?.key === key ? known.current.ids : null;
    known.current = { key, ids: new Set([...(old ?? []), ...all.map((x) => x.id)]) };
    return old ? all.filter((x) => !old.has(x.id)) : [];
  };
}

/**
 * A device notification for each new thing the other person does, while the page is not being looked at.
 * With "show text" off, it only says who did what kind of thing, so people nearby can't read it.
 */
export function useNotices(s: State | null, me: string | null, t: Text) {
  const fresh = useFresh();
  useEffect(() => {
    if (!s || !me) return;
    const news = fresh(me, notesFor(s, me, t));
    if (!document.hidden || (PUSH_ON && s.push?.[me])) return; // with ntfy on, that app already tells them: no double alert
    const show = previewOn();
    news.slice(0, 6).forEach((x) => void notify(show ? x.title : hidden(s, t, x), show ? x.body : "", x.id));
  }, [s, me, t]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Closed-app alerts: when I do something for my partner, this phone tells the ntfy app on their phone.
 * Only the hidden text is sent ("Mochi sent you a message"), never the message itself.
 */
export function usePushOut(s: State | null, me: string | null, t: Text) {
  const fresh = useFresh();
  useEffect(() => {
    if (!s || !me || !PUSH_ON) return;
    const other = s.players.find((p) => p.id !== me);
    const topic = other && s.push?.[other.id];
    if (!other || !topic) return;
    const news = fresh(`${me}>${other.id}`, notesFor(s, other.id, t)).filter((x) => x.who === me);
    news.slice(0, 3).forEach((x) => void ntfy(topic, hidden(s, t, x)));
  }, [s, me, t]); // eslint-disable-line react-hooks/exhaustive-deps
}
