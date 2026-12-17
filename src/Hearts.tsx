import { useRef, useState } from "react";
import { timeAgo, type Ctx } from "./App";
import { fmt } from "./text";
import { player, sendHeart } from "./store";
import { burst } from "./fx";

export function HeartsView({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const [note, setNote] = useState("");
  const [pulse, setPulse] = useState(0);
  const big = useRef<HTMLButtonElement>(null);
  const to = s.players.find((p) => p.id !== s.me) ?? player(s, s.me);

  const send = () => {
    ctx.update((x) => sendHeart(x, to.id, note.trim()));
    burst(big.current, ["💖", "💗", "💕", "💘", "✨"], 24);
    setPulse(pulse + 1);
    setNote("");
    ctx.toast(`💗 ${t.heartSent}`);
  };

  return (
    <>
      <section className="heart-stage">
        <button ref={big} key={pulse} className="big-heart" onClick={send} aria-label={fmt(t.sendHeart, { name: to.name })}>
          <span aria-hidden="true">💗</span>
        </button>
        <p className="center-text">{fmt(t.sendHeart, { name: `${to.emoji} ${to.name}` })}</p>
        <label className="field note">
          <span className="sr">{t.heartNote}</span>
          <input value={note} placeholder={t.heartNote} maxLength={140}
            onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
        </label>
      </section>

      <div className="grid counts">
        {s.players.map((p) => (
          <div key={p.id} className="panel count">
            <span className="ava" aria-hidden="true">{p.emoji}</span>
            <div>
              <p className="muted small">{fmt(t.heartsOf, { name: p.name })}</p>
              <strong className="num">{s.hearts.filter((h) => h.to === p.id).length}</strong>
            </div>
          </div>
        ))}
      </div>

      {s.hearts.length === 0 ? <p className="panel state muted">{t.heartsEmpty}</p> : (
        <ol className="notes">
          {s.hearts.slice(0, 60).map((h) => (
            <li key={h.id} className={`note-item ${h.from === s.me ? "mine" : ""}`}>
              <span aria-hidden="true">{player(s, h.from).emoji} → {player(s, h.to).emoji}</span>
              <p>{h.text || "💗"}</p>
              <time className="muted small">{timeAgo(h.at, lang)}</time>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
