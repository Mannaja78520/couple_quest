// Keeps this phone, the other phone and other open tabs in step, and sends device notifications.
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { claim, merge } from "./merge";
import { notify, previewOn } from "./notify";
import { asksFor, chatOf, load, msgText, news, player, unreadChat, unseenQuests, type State } from "./store";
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

/**
 * A device notification for each new thing the other person does, while the page is not being looked at.
 * With "show text" off, it only says who did what kind of thing, so people nearby can't read it.
 */
export function useNotices(s: State | null, me: string | null, t: Text) {
  const known = useRef<{ me: string; ids: Set<string> } | null>(null);
  useEffect(() => {
    if (!s || !me) { known.current = null; return; }
    const name = (id: string) => player(s, id).name;
    type Note = { id: string; title: string; body: string; hide: keyof Text; who: string };
    const { answers, hearts } = news(s, me);
    const heartGroups = new Map<string, { n: number; from: string; text: string }>();
    for (const h of hearts) {
      const g = h.id.split("~")[0], x = heartGroups.get(g);
      heartGroups.set(g, { n: (x?.n ?? 0) + 1, from: h.from, text: h.text });
    }
    const mine = new Map(chatOf(s).filter((m) => m.from === me).map((m) => [m.id, m]));
    const all: Note[] = [
      ...asksFor(s, me).map((a) => ({
        id: `a${a.id}`, body: a.text, hide: "nPrivAsk" as const, who: a.from,
        title: fmt({ quest: t.askQuest, give: t.askGive, stamps: t.askStamps, redeem: t.askRedeem, coupon: t.askCoupon }[a.kind], { from: name(a.from), n: a.n ?? 1 }),
      })),
      ...answers.map((a) => ({ id: `r${a.id}`, body: a.text, hide: "nPrivAnswer" as const, who: a.to, title: fmt(a.state === "yes" ? t.noteYes : t.noteNo, { name: name(a.to) }) })),
      ...[...heartGroups].map(([g, h]) => ({ id: `h${g}`, body: h.text, hide: "nPrivHeart" as const, who: h.from, title: `💗 ${fmt(t.gainHearts, { name: name(h.from), n: h.n })}` })),
      ...unreadChat(s, me).slice(-5).map((m) => ({ id: `m${m.id}`, body: msgText(m), hide: "nPrivMsg" as const, who: m.from, title: `💬 ${name(m.from)}` })),
      ...[...mine.values()].flatMap((m) => Object.entries(m.re ?? {}).filter(([who]) => who !== me).map(([who, e]) => ({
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
    const old = known.current?.me === me ? known.current.ids : null;
    if (old && document.hidden) {
      const fresh = all.filter((x) => !old.has(x.id));
      const reply = fresh.some((x) => x.id[0] === "r"); // hearts that come with a quest answer are one event
      const show = previewOn();
      fresh.filter((x) => !(reply && x.id[0] === "h")).slice(0, 6).forEach((x) =>
        void notify(show ? x.title : fmt(t[x.hide] as string, { name: name(x.who) }), show ? x.body : "", x.id));
    }
    known.current = { me, ids: new Set([...(old ?? []), ...all.map((x) => x.id)]) };
  }, [s, me, t]);
}
