import { useRef, useState, type CSSProperties } from "react";
import type { Ctx } from "./App";
import { fmt } from "./text";
import { addStamps, canRedeem, cardSheets, player, redeem, removeStamp, useCoupon, type CardType, type Coupon, type Sheet } from "./store";
import { Ava, inkOf, timeAgo } from "./ui";
import { burst, confetti } from "./fx";

const FRESH_MS = 2500;
const cardStyle = (c: CardType) => ({ "--c": c.color } as CSSProperties);

export function CardsView({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  return (
    <>
      <div className="list">{s.cards.map((c) => <CardFull key={c.id} ctx={ctx} card={c} />)}</div>
      <Coupons ctx={ctx} />
      {s.rules.length > 0 && (
        <details className="panel rules">
          <summary>📋 {t.rules}</summary>
          <ol>{s.rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
        </details>
      )}
    </>
  );
}

/** Coupons won from quests. The owner taps "use" when the partner pays it back. */
function Coupons({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const all = s.coupons ?? [];
  const open = all.filter((c) => !c.used);
  const used = all.filter((c) => c.used).slice(0, 10);
  const item = (c: Coupon) => {
    const from = player(s, c.from);
    return (
      <li key={c.id} className={`coupon${c.used ? " used" : ""}`}>
        <span className="c-emoji" aria-hidden="true">🎟️</span>
        <div className="grow">
          <p className="c-text">{c.text}</p>
          <p className="q-who muted small"><Ava p={from} ink={inkOf(s, c.from)} size="sm" /> {from.name} · {timeAgo(c.used ?? c.at, lang)}</p>
        </div>
        {c.used ? <span className="chip ok">{t.usedCoupon}</span> : c.owner === s.me ? (
          <button className="small" onClick={() => { ctx.update((x) => useCoupon(x, c.id)); ctx.toast(fmt(t.couponUsed, { text: c.text })); }}>{t.useCoupon}</button>
        ) : null}
      </li>
    );
  };
  return (
    <section>
      <h2 className="sec">🎟️ {t.coupons} <span className="count-num">{open.length}</span></h2>
      {all.length === 0 ? <p className="panel state muted">{t.couponsEmpty}</p> : (
        <ul className="coupons">{open.map(item)}{used.map(item)}</ul>
      )}
    </section>
  );
}

function CardFull({ ctx, card }: { ctx: Ctx; card: CardType }) {
  const { s, t } = ctx;
  const [reason, setReason] = useState("");
  const [count, setCount] = useState(1);
  const [err, setErr] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const sheets = cardSheets(s, card);
  const owner = player(s, card.owner);
  const giver = player(s, card.giver);
  const isGiver = s.me === card.giver;
  const isOwner = s.me === card.owner;
  const last = sheets[sheets.length - 1];
  const lastStamp = last.stamps[last.stamps.length - 1];
  const pickedStamp = sheets.flatMap((x) => x.stamps).find((x) => x.id === picked);

  const stamp = () => {
    if (!reason.trim()) { setErr(t.needReason); return; }
    setErr("");
    ctx.update((x) => addStamps(x, card, count, reason.trim()));
    burst(btn.current, [card.emoji, "✨", "💫"], 14);
    ctx.toast(`${card.emoji} +${count} · ${reason.trim()}`);
    setReason(""); setCount(1);
  };

  return (
    <article className="card" style={cardStyle(card)}>
      <header className="card-head">
        <span className="card-emoji" aria-hidden="true">{card.emoji}</span>
        <div>
          <h2>{card.title}</h2>
          <p className="muted small">{fmt(t.collects, { owner: `${owner.emoji} ${owner.name}`, giver: `${giver.emoji} ${giver.name}` })}</p>
        </div>
      </header>
      <p className="earn">{card.howToEarn}</p>

      {sheets.map((sh, i) => <SheetView key={sh.id} ctx={ctx} card={card} sheet={sh} index={i} picked={picked} pick={setPicked} />)}

      {pickedStamp && (
        <p className="stamp-info pop">
          {card.emoji} {pickedStamp.reason} · <span className="muted">{player(s, pickedStamp.by).name} · {new Date(pickedStamp.at).toLocaleDateString()}</span>
        </p>
      )}

      {isGiver ? (
        <div className="stamp-form">
          <label className="field grow">
            <span>{t.reason}</span>
            <input value={reason} placeholder={t.reasonPh} maxLength={120}
              onChange={(e) => { setReason(e.target.value); if (err) setErr(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") stamp(); }} aria-invalid={!!err} />
          </label>
          <div className="field">
            <span>{t.count}</span>
            <div className="stepper">
              <button aria-label="-" onClick={() => setCount(Math.max(1, count - 1))}>−</button>
              <output aria-live="polite">{count}</output>
              <button aria-label="+" onClick={() => setCount(Math.min(card.slots, count + 1))}>+</button>
            </div>
          </div>
          <button ref={btn} className="primary stamp-btn" onClick={stamp}>{card.emoji} {t.stampBtn}</button>
          {err && <p className="err small" role="alert">{err}</p>}
          {lastStamp && (
            <button className="ghost small" onClick={() => ctx.update((x) => removeStamp(x, last.id, lastStamp.id))}>↩ {t.undo}</button>
          )}
        </div>
      ) : <p className="muted small">✋ {fmt(t.onlyGiver, { giver: `${giver.emoji} ${giver.name}` })}</p>}

      {card.rewards.length > 0 && (
        <>
          <h3>{t.rewards}</h3>
          <ul className="rewards">
            {card.rewards.map((r) => {
              const ok = canRedeem(s, card, r);
              return (
                <li key={r.id} className={ok ? "ready" : ""}>
                  <span className="r-emoji" aria-hidden="true">{r.emoji}</span>
                  <div className="grow">
                    <strong>{r.name}</strong>
                    <p className="muted small">{fmt(r.unit === "sheets" ? t.needSheets : t.needStamps, { n: r.need })}</p>
                  </div>
                  {isOwner ? (
                    <button className={ok ? "primary" : ""} disabled={!ok} title={ok ? "" : t.notEnough}
                      onClick={(e) => {
                        ctx.update((x) => redeem(x, card, r));
                        burst(e.currentTarget, [r.emoji, "🎉", "💖"], 20);
                        confetti();
                        ctx.toast(fmt(t.redeemed, { name: r.name }));
                      }}>
                      {ok ? t.redeem : t.notEnough}
                    </button>
                  ) : <span className="muted small">{fmt(t.onlyOwner, { owner: owner.name })}</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </article>
  );
}

function SheetView({ ctx, card, sheet, index, picked, pick }: {
  ctx: Ctx; card: CardType; sheet: Sheet; index: number; picked: string | null; pick: (id: string | null) => void;
}) {
  const { t } = ctx;
  const full = sheet.stamps.length >= card.slots;
  const now = Date.now();
  return (
    <div className={`sheet ${full ? "is-full" : ""}`}>
      <div className="sheet-head small">
        <span>{fmt(t.sheet, { n: index + 1 })}</span>
        <span>{full ? `✅ ${t.full} · ${t.keep}` : `${sheet.stamps.length}/${card.slots}`}</span>
      </div>
      <div className="slots" style={{ "--n": Math.min(card.slots, 7) } as CSSProperties}>
        {Array.from({ length: card.slots }, (_, i) => {
          const st = sheet.stamps[i];
          if (!st) return <span key={`e${i}`} className="slot"><em>{i + 1}</em></span>;
          return (
            <button key={st.id} className={`slot filled ${now - st.at < FRESH_MS ? "fresh" : ""} ${picked === st.id ? "picked" : ""}`}
              title={st.reason} aria-label={`${i + 1}: ${st.reason}`} aria-pressed={picked === st.id}
              onClick={() => pick(picked === st.id ? null : st.id)}>
              <span>{card.emoji}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
