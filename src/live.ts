// Keeps this phone, the other phone and other open tabs in step, and sends device notifications.
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { claim, merge } from "./merge";
import { notify } from "./notify";
import { asksFor, load, msgText, news, player, unreadChat, unseenQuests, type State } from "./store";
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

/** A device notification for each new thing, only while the page is not being looked at. */
export function useNotices(s: State | null, me: string | null, t: Text) {
  const known = useRef<{ me: string; ids: Set<string> } | null>(null);
  useEffect(() => {
    if (!s || !me) { known.current = null; return; }
    const name = (id: string) => player(s, id).name;
    const { answers, hearts } = news(s, me);
    const all = [
      ...asksFor(s, me).map((a) => ({
        id: `a${a.id}`, body: a.text,
        title: fmt({ quest: t.askQuest, give: t.askGive, stamps: t.askStamps, redeem: t.askRedeem, coupon: t.askCoupon }[a.kind], { from: name(a.from), n: a.n ?? 1 }),
      })),
      ...answers.map((a) => ({ id: `r${a.id}`, body: a.text, title: fmt(a.state === "yes" ? t.noteYes : t.noteNo, { name: name(a.to) }) })),
      ...hearts.map((h) => ({ id: `h${h.id}`, body: h.text, title: fmt(t.gainHearts, { name: name(h.from), n: 1 }) })),
      ...unreadChat(s, me).slice(-3).map((m) => ({ id: `m${m.id}`, body: msgText(m), title: `💬 ${name(m.from)}` })),
      ...unseenQuests(s, me).map((q) => ({ id: `q${q.id}`, body: q.title, title: `${q.urgent ? "🚨 " : ""}${fmt(t.newFrom, { name: name(q.by ?? "") })}` })),
    ];
    const old = known.current?.me === me ? known.current.ids : null;
    if (old && document.hidden) {
      const fresh = all.filter((x) => !old.has(x.id));
      const reply = fresh.some((x) => x.id[0] === "r"); // hearts that come with a quest answer are one event
      fresh.filter((x) => !(reply && x.id[0] === "h")).slice(0, 4).forEach((x) => void notify(x.title, x.body, x.id));
    }
    known.current = { me, ids: new Set([...(old ?? []), ...all.map((x) => x.id)]) };
  }, [s, me, t]);
}
