import { useState, type CSSProperties } from "react";
import type { Ctx } from "./App";
import { fmt } from "./text";
import { askCoupon, askRedeem, askStamps, canRedeem, cardGiver, cardSheets, giveStamps, player, takeStamps, type CardType, type Coupon, type Sheet } from "./store";
import { AskLine } from "./Sheets";
import { Ava, inkOf, Stepper, timeAgo } from "./ui";

const FRESH_MS = 2500;
const cardStyle = (c: CardType) => ({ "--c": c.color } as CSSProperties);
const waiting = (ctx: Ctx) => (ctx.s.asks ?? []).filter((a) => a.state === "wait");

export function CardsView({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const owners = s.players.filter((p) => s.cards.some((c) => c.owner === p.id));
  const [pick, setPick] = useState(s.me);
  const whose = owners.some((p) => p.id === pick) ? pick : owners[0]?.id;
  const shown = s.cards.filter((c) => c.owner === whose || !owners.length);
  return (
    <>
      {owners.length > 1 && (
        <fieldset className="seg"><legend className="sr">{t.whoseCards}</legend>
          {owners.map((p) => (
            <label key={p.id} className={p.id === whose ? "on" : ""}>
              <input type="radio" name="whose" checked={p.id === whose} onChange={() => setPick(p.id)} />
              <Ava p={p} ink={inkOf(s, p.id)} size="sm" /> {p.id === s.me ? t.mine : fmt(t.cardsOf, { name: p.name })}
            </label>
          ))}
        </fieldset>
      )}
      <div className="list">{shown.map((c) => <CardFull key={c.id} ctx={ctx} card={c} />)}</div>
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

function Coupons({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const all = s.coupons ?? [];
  if (all.length === 0) return null;
  const open = all.filter((c) => !c.used), used = all.filter((c) => c.used).slice(0, 10);
  const use = (c: Coupon) => {
    const to = player(s, c.from !== c.owner ? c.from : s.players.find((p) => p.id !== c.owner)?.id ?? "").name;
    ctx.sure({
      emoji: "🎟️", title: t.sureCoupon, body: fmt(t.sureAskBody, { title: c.text, name: to }), yes: t.yesSend,
      run: () => { ctx.update((x) => askCoupon(x, c.id)); ctx.pop({ emoji: "📨", text: fmt(t.popSent, { name: to }) }); },
    });
  };
  return (
    <section>
      <h2 className="sec">🎟️ {t.coupons} <span className="count-num">{open.length}</span></h2>
      <ul className="coupons">
        {[...open, ...used].map((c) => {
          const owner = player(s, c.owner), ask = waiting(ctx).find((a) => a.kind === "coupon" && a.ref === c.id);
          return (
            <li key={c.id} className={`coupon${c.used ? " used" : ""}`}>
              <span className="c-emoji" aria-hidden="true">🎟️</span>
              <div className="grow">
                <p className="c-text">{c.text}</p>
                <p className="q-who muted small"><Ava p={owner} ink={inkOf(s, c.owner)} size="sm" /> {owner.name} · {timeAgo(c.used ?? c.at, lang)}</p>
              </div>
              {c.used ? <span className="chip ok">{t.usedCoupon}</span> : ask ? <AskLine ctx={ctx} a={ask} />
                : c.owner === s.me && <button className="small" onClick={() => use(c)}>{t.useCoupon}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The giver gives stamps at once. The collector asks for them, and the giver answers. A reason is optional. */
function StampForm({ ctx, card, giving, to }: { ctx: Ctx; card: CardType; giving: boolean; to: string }) {
  const { t } = ctx;
  const [reason, setReason] = useState("");
  const [n, setN] = useState(1);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const why = reason.trim();
    if (giving) {
      ctx.update((x) => giveStamps(x, card, n, why));
      ctx.pop({ emoji: card.emoji, text: fmt(t.popGave, { name: to, n }), big: true });
    } else {
      ctx.update((x) => askStamps(x, card, n, why));
      ctx.pop({ emoji: "📨", text: fmt(t.popSent, { name: to }) });
    }
    setReason(""); setN(1);
  };
  return (
    <form className="stamp-form" onSubmit={submit}>
      <label className="field grow"><span>{t.reasonOpt}</span>
        <input value={reason} maxLength={120} placeholder={t.reasonPh} enterKeyHint="send" onChange={(e) => setReason(e.target.value)} /></label>
      <div className="field"><span>{t.count}</span><Stepper value={n} max={999} label={t.count} onChange={setN} /></div>
      <button className="primary stamp-btn">{card.emoji} {giving ? t.giveBtn : t.askBtn}</button>
    </form>
  );
}

/** Either person takes stamps off the card at once. */
function TakeForm({ ctx, card, have }: { ctx: Ctx; card: CardType; have: number }) {
  const { t } = ctx;
  const [n, setN] = useState(1);
  const k = Math.min(n, have);
  return (
    <details className="ask-fold">
      <summary>➖ {t.takeStamps}</summary>
      <div className="take-row">
        <Stepper value={k} max={Math.max(1, have)} label={t.count} onChange={setN} />
        <button className="danger" onClick={() => ctx.sure({
          emoji: "➖", title: fmt(t.sureTake2, { n: k }), body: card.title, yes: t.yesTake2,
          run: () => { ctx.update((x) => takeStamps(x, card, k)); setN(1); },
        })}>{fmt(t.takeN, { n: k })}</button>
      </div>
    </details>
  );
}

function CardFull({ ctx, card }: { ctx: Ctx; card: CardType }) {
  const { s, t, lang } = ctx;
  const [picked, setPicked] = useState<string | null>(null);
  const giverId = cardGiver(s, card) ?? card.giver;
  const owner = player(s, card.owner), giver = player(s, giverId);
  const giving = s.me === giverId, mine = s.me === card.owner;
  const sheets = cardSheets(s, card), stamps = sheets.flatMap((x) => x.stamps);
  const show = stamps.find((x) => x.id === picked);
  const asks = waiting(ctx).filter((a) => a.ref === card.id);
  const moving = asks.filter((a) => a.kind === "give" || a.kind === "stamps");
  const open = moving.filter((a) => a.kind === "stamps"); // old "give" offers still show until answered
  const other = giving ? owner.name : giver.name;

  return (
    <article className="card" style={cardStyle(card)}>
      <header className="card-head">
        <span className="card-emoji" aria-hidden="true">{card.emoji}</span>
        <div className="grow"><h2>{card.title}</h2><p className="muted small">{fmt(t.collects, { owner: owner.name, giver: giver.name })}</p></div>
      </header>
      {card.howToEarn && <p className="earn">{card.howToEarn}</p>}
      {sheets.map((x, i) => <SheetView key={x.id} ctx={ctx} card={card} sheet={x} index={i} picked={picked} pick={setPicked} />)}
      {show && <p className="stamp-info pop">{show.reason} · {player(s, show.by).name} · {new Date(show.at).toLocaleDateString(lang)}</p>}

      {moving.map((a) => <div key={a.id} className="ask-row"><span className="grow small">{card.emoji} +{a.n ?? 1} · {a.text}</span><AskLine ctx={ctx} a={a} /></div>)}
      {giving && <StampForm ctx={ctx} card={card} giving to={other} />}
      {open.length === 0 && mine && !giving && (
        <details className="ask-fold"><summary>🙋 {t.askMore}</summary><StampForm ctx={ctx} card={card} giving={false} to={other} /></details>
      )}
      {!giving && !mine && <p className="muted small">✋ {fmt(t.onlyGiver, { giver: giver.name })}</p>}
      {(giving || mine) && stamps.length > 0 && <TakeForm ctx={ctx} card={card} have={stamps.length} />}

      {card.rewards.length > 0 && (
        <>
          <h3>{t.rewards}</h3>
          <ul className="rewards">
            {card.rewards.map((r) => {
              const ok = canRedeem(s, card, r), ask = asks.find((a) => a.kind === "redeem" && a.reward === r.id);
              return (
                <li key={r.id} className={ok ? "ready" : ""}>
                  <span className="r-emoji" aria-hidden="true">{r.emoji}</span>
                  <div className="grow"><strong>{r.name}</strong>
                    <p className="muted small">{fmt(r.unit === "sheets" ? (r.need === 1 ? t.needSheetsOne : t.needSheets) : r.need === 1 ? t.needStampsOne : t.needStamps, { n: r.need })}</p></div>
                  {ask ? <AskLine ctx={ctx} a={ask} />
                    : mine ? <button className={ok ? "primary" : ""} disabled={!ok} onClick={() => ctx.sure({
                        emoji: r.emoji, title: t.sureRedeem, body: fmt(t.sureAskBody, { title: r.name, name: giver.name }), yes: t.yesSend,
                        run: () => { ctx.update((x) => askRedeem(x, card, r)); ctx.pop({ emoji: "📨", text: fmt(t.popSent, { name: giver.name }) }); },
                      })}>{ok ? t.redeem : t.notEnough}</button>
                    : ok && <span className="muted small">{fmt(t.onlyOwner, { owner: owner.name })}</span>}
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
