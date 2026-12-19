import { useRef, useState } from "react";
import type { Ctx } from "./App";
import { Ava, inkOf, Stepper, timeAgo } from "./ui";
import { fmt } from "./text";
import { liveHearts, player, sendHeart, takeHearts } from "./store";
import { burst } from "./fx";

export function HeartsView({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const [note, setNote] = useState("");
  const [n, setN] = useState(1);
  const [taking, setTaking] = useState<string | null>(null);
  const [k, setK] = useState(1);
  const live = liveHearts(s);
  const big = useRef<HTMLButtonElement>(null);
  const to = s.players.find((p) => p.id !== s.me) ?? player(s, s.me);

  const send = () => {
    ctx.update((x) => sendHeart(x, to.id, note.trim(), n));
    burst(big.current, ["💖", "💗", "💕", "💘", "✨"], Math.min(60, 20 + n * 4));
    setNote(""); setN(1);
    ctx.toast(`💗 ${n > 1 ? `+${n} ` : ""}${t.heartSent}`);
  };

  return (
    <>
      <section className="heart-stage">
        <button ref={big} className="big-heart" onClick={send} aria-label={fmt(t.sendHeart, { name: to.name })}>
          <span aria-hidden="true">💗</span>
        </button>
        <p className="center-text">{fmt(t.sendHeart, { name: to.name })}</p>
        <label className="field note">
          <span className="sr">{t.heartNote}</span>
          <input value={note} enterKeyHint="send" placeholder={t.heartNote} maxLength={140}
            onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
        </label>
        <div className="field heart-n"><span>{t.count}</span><Stepper value={n} max={99} label={t.count} onChange={setN} /></div>
      </section>

      <ul className="tally">
        {s.players.map((p) => {
          const has = live.filter((h) => h.to === p.id).length;
          return (
            <li key={p.id} title={fmt(t.heartsOf, { name: p.name })}>
              <Ava p={p} ink={inkOf(s, p.id)} size="sm" />
              <span className="sr">{fmt(t.heartsOf, { name: p.name })}</span>
              <strong className="num">{has}</strong>
              {has > 0 && <button className="ghost small" aria-expanded={taking === p.id}
                aria-label={fmt(t.takeHeartsOf, { name: p.name })} onClick={() => { setTaking(taking === p.id ? null : p.id); setK(1); }}>➖</button>}
            </li>
          );
        })}
      </ul>
      {taking && (() => {
        const p = player(s, taking), has = live.filter((h) => h.to === taking).length, m = Math.min(k, Math.max(1, has));
        return has > 0 && (
          <div className="panel take-row">
            <span className="grow">{fmt(t.takeHeartsOf, { name: p.name })}</span>
            <Stepper value={m} max={has} label={t.count} onChange={setK} />
            <button className="danger" onClick={() => ctx.sure({
              emoji: "➖", title: fmt(t.sureTakeHearts, { name: p.name, n: m }), yes: t.yesTake2,
              run: () => { ctx.update((x) => takeHearts(x, taking, m)); setTaking(null); },
            })}>{fmt(t.takeN, { n: m })}</button>
          </div>
        );
      })()}

      {live.length === 0 ? <p className="panel state muted">{t.heartsEmpty}</p> : (
        <ol className="notes">
          {live.slice(0, 60).map((h) => (
            <li key={h.id} className={`note-item ${h.from === s.me ? "mine" : ""}`}>
              <span className="q-who small"><Ava p={player(s, h.from)} size="sm" /> → <Ava p={player(s, h.to)} size="sm" /></span>
              <p>{h.text || "💗"}</p>
              <time className="muted small">{timeAgo(h.at, lang)}</time>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
