// Pop-ups inside the page: "are you sure?", "they ask you", "you got this", and the short bouncing card after a tap.
import { useEffect, useRef, type ReactNode } from "react";
import type { Ctx } from "./App";
import { fmt } from "./text";
import { ackNews, answerAsk, askValid, asksFor, cancelAsk, news, player, questRewards, type Ask } from "./store";
import { confetti } from "./fx";
import { rewardLabel } from "./Quests";
import { Ava, Icon, inkOf } from "./ui";

export type Sure = { emoji: string; title: string; body?: string; yes: string; run: () => void };
export type Pop = { emoji: string; text: string; big?: boolean };

/**
 * One <dialog> that is always in the page, so opening and closing are plain CSS transitions that can turn around halfway.
 * show = what is open (a new value means new content), null = closed. The page is usable again as soon as it starts closing.
 */
export function SheetHost({ show, onClose, children }: { show: string | null; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const last = useRef<ReactNode>(null);
  if (show !== null) last.current = children; // keep the old content while it fades out

  useEffect(() => {
    const d = box.current;
    if (!d) return;
    if (show === null) { if (d.open) d.close(); return; }
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [show]);

  return (
    <dialog ref={box} className="sheet-host" aria-labelledby="sheet-h"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClose={() => { if (show !== null && !box.current?.open) onClose(); }}>
      <div className="sheet-back" onClick={onClose} />
      <div className="sheet-panel">{last.current}</div>
    </dialog>
  );
}

const Head = ({ emoji, children }: { emoji: string; children: ReactNode }) => (
  <>
    <span className="sheet-emoji" aria-hidden="true">{emoji}</span>
    <h2 id="sheet-h" tabIndex={-1}>{children}</h2>
  </>
);

export function SureSheet({ ctx, x, onClose }: { ctx: Pick<Ctx, "t">; x: Sure; onClose: () => void }) {
  const done = useRef(false); // a fast double tap must not send twice
  return (
    <>
      <Head emoji={x.emoji}>{x.title}</Head>
      {x.body && <p className="sheet-body muted">{x.body}</p>}
      <div className="sheet-btns">
        <button className="primary big" onClick={() => { if (done.current) return; done.current = true; onClose(); x.run(); }}>{x.yes}</button>
        <button className="big" onClick={onClose}>{ctx.t.cancel}</button>
      </div>
    </>
  );
}

/** "Mochi finished the quest", "Mochi asks for 2 stamps"... */
export function askTitle({ s, t }: Ctx, a: Ask) {
  const key = { quest: t.askQuest, give: t.askGive, stamps: t.askStamps, redeem: t.askRedeem, coupon: t.askCoupon }[a.kind];
  return fmt(key, { from: player(s, a.from).name, n: a.n ?? 1 });
}

export function AskSheet({ ctx, a, onLater }: { ctx: Ctx; a: Ask; onLater: () => void }) {
  const { s, t } = ctx;
  const list = asksFor(s, s.me);
  const at = list.findIndex((x) => x.id === a.id);
  const ok = askValid(s, a);
  const from = player(s, a.from);
  const card = s.cards.find((c) => c.id === a.ref);
  const quest = a.kind === "quest" ? s.quests.find((q) => q.id === a.ref) : undefined;
  const reward = card?.rewards.find((r) => r.id === a.reward);
  const emoji = quest?.emoji ?? reward?.emoji ?? card?.emoji ?? "🎟️";
  const gets = quest ? questRewards(quest).map((r) => rewardLabel(ctx, r)).filter(Boolean)
    : card && (a.kind === "give" || a.kind === "stamps") ? [`${card.emoji} ${card.title} +${a.n ?? 1}`] : [];

  const answer = (yes: boolean) => {
    ctx.update((x) => answerAsk(x, a.id, yes));
    ctx.pop(yes ? { emoji: "🎉", text: a.kind === "give" ? t.popTook : t.popYes, big: true }
      : { emoji: "↩️", text: fmt(t.popNo, { name: from.name }) });
  };

  return (
    <>
      {list.length > 1 && at >= 0 && <span className="sheet-count chip">{at + 1}/{list.length}</span>}
      <Head emoji={emoji}>{askTitle(ctx, a)}</Head>
      <p className="sheet-body"><b>{a.text}</b></p>
      {reward && card && <p className="sheet-body muted small">{card.emoji} {card.title} · {fmt(reward.unit === "sheets" ? t.needSheets : t.needStamps, { n: reward.need })}</p>}
      {gets.length > 0 && <ul className="q-rewards">{gets.map((g, i) => <li key={i}>{g}</li>)}</ul>}
      {ok ? <p className="sheet-body">{a.kind === "give" ? t.sureTake : fmt(t.sureYes, { name: from.name })}</p>
        : <p className="sheet-body err">{t.notValid}</p>}
      <div className="sheet-btns">
        {ok && <button className="primary big" onClick={() => answer(true)}>{a.kind === "give" ? t.yesTake : t.yesGive}</button>}
        <button className="big" onClick={() => answer(false)}>{t.notYet}</button>
        <button className="ghost" onClick={onLater}>{t.later}</button>
      </div>
    </>
  );
}

/** What happened while this person was away: rewards, answers and hearts. */
export function GainSheet({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const { answers, hearts } = news(s, s.me);
  const won = hearts.length > 0 || answers.some((a) => a.state === "yes" && a.kind !== "give");
  const senders = [...new Set(hearts.map((h) => h.from))];
  const close = () => {
    ctx.update((x) => ackNews(x, x.me));
    if (won) confetti(40);
  };
  const line = (a: Ask) => {
    const name = player(s, a.to).name, title = a.text;
    const card = s.cards.find((c) => c.id === a.ref);
    if (a.state === "no") return { e: "↩️", text: fmt(t.ansNo, { name, title }), gets: [] as string[] };
    if (a.kind === "quest") {
      const q = s.quests.find((x) => x.id === a.ref);
      const gets = (q ? questRewards(q).filter((r) => r.kind !== "gift").map((r) => rewardLabel(ctx, r)).filter(Boolean) : [])
        .concat((a.got ?? []).map((g) => `🎁 ${g}`));
      return { e: "🏆", text: fmt(t.ansQuest, { name, title }), gets };
    }
    if (a.kind === "redeem") return { e: "🎁", text: fmt(t.ansRedeem, { name, title }), gets: [] };
    if (a.kind === "coupon") return { e: "🎟️", text: fmt(t.ansCoupon, { name, title }), gets: [] };
    if (a.kind === "give") return { e: "✅", text: fmt(t.ansGive, { name, n: a.n ?? 1 }), gets: [] };
    return { e: card?.emoji ?? "🎫", text: fmt(t.ansStamps, { name }), gets: [`${card?.emoji ?? "🎫"} ${card?.title ?? ""} +${a.n ?? 1}`] };
  };
  return (
    <>
      <Head emoji={won ? "🎁" : "💌"}>{won ? t.gainTitle : t.newsTitle}</Head>
      <ul className="gains">
        {answers.map((a) => {
          const x = line(a);
          return (
            <li key={a.id}>
              <span className="g-emoji" aria-hidden="true">{x.e}</span>
              <div className="grow"><p>{x.text}</p>{x.gets.length > 0 && <ul className="q-rewards">{x.gets.map((g, i) => <li key={i}>{g}</li>)}</ul>}</div>
            </li>
          );
        })}
        {senders.map((id) => {
          const mine = hearts.filter((h) => h.from === id), p = player(s, id);
          const notes = [...new Set(mine.map((h) => h.text).filter(Boolean))].slice(0, 4);
          return (
            <li key={id}>
              <Ava p={p} ink={inkOf(s, id)} size="sm" />
              <div className="grow"><p>{fmt(t.gainHearts, { name: p.name, n: mine.length })}</p>{notes.map((n) => <p key={n} className="muted small">“{n}”</p>)}</div>
            </li>
          );
        })}
      </ul>
      <div className="sheet-btns"><button className="primary big" onClick={close}>{t.great}</button></div>
    </>
  );
}

/** The state of one open request, on a quest, card or coupon. */
export function AskLine({ ctx, a }: { ctx: Ctx; a: Ask }) {
  const { s, t } = ctx;
  if (a.to === s.me) return <button className="primary" onClick={() => ctx.openAsk(a.id)}><Icon name="check" size={18} /> {t.seeConfirm}</button>;
  return (
    <span className="ask-line">
      <span className="chip wait"><Icon name="clock" size={14} /> {fmt(t.waitingFor, { name: player(s, a.to).name })}</span>
      {a.from === s.me && <button className="ghost small" onClick={() => ctx.update((x) => cancelAsk(x, a.id))}>{t.takeBack}</button>}
    </span>
  );
}

/** The bouncing card after a request or a "yes". It never blocks taps. */
export function PopView({ x }: { x: (Pop & { id: number }) | null }) {
  return (
    <div className="pop-wrap" role="status" aria-live="polite">
      {x && <div key={x.id} className={`pop-card${x.big ? " big" : ""}`}><span aria-hidden="true">{x.emoji}</span><b>{x.text}</b></div>}
    </div>
  );
}
