import { useMemo, useRef, useState } from "react";
import type { Ctx } from "./App";
import { Feed } from "./App";
import { fmt } from "./text";
import {
  approver, asksFor, deleteQuest, emailOf, markSeen, player, questLink, questRewards, questToday, sendQuest, uid,
  unseenQuests, upsertQuest, type Quest, type QuestReward,
} from "./store";
import { AskLine, askTitle } from "./Sheets";
import { ShareButtons } from "./Share";
import { Ava, Icon, inkOf, Stepper, tilt } from "./ui";

const EMOJIS = ["📜", "🎯", "🧹", "🍳", "📚", "💪", "🛒", "💌", "🌙", "🎮", "🚶", "🫶"];
const RK_EMOJI = { stamps: "🎫", hearts: "💗", coupon: "🎟️", gift: "🎁" } as const;
const order = (a: Quest, b: Quest) => Number(!!b.urgent) - Number(!!a.urgent) || (b.createdAt ?? 0) - (a.createdAt ?? 0);

/** "🐱 Cat card +2", "💗 +3", "🎟️ 15 minute massage" */
export function rewardLabel({ s }: Pick<Ctx, "s">, r: QuestReward): string {
  if (r.kind === "stamps") { const c = s.cards.find((x) => x.id === r.cardId); return c ? `${c.emoji} ${c.title} +${r.n}` : ""; }
  if (r.kind === "hearts") return `💗 +${r.n}`;
  return r.text ? `${RK_EMOJI[r.kind]} ${r.text}` : "";
}

export function QuestsView({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const [editing, setEditing] = useState<Quest | null>(null);
  const [sharing, setSharing] = useState<Quest | null>(null);
  const [fresh, setFresh] = useState(() => new Set(unseenQuests(s, s.me).map((q) => q.id)));
  const { active, done } = useMemo(() => ({
    active: s.quests.filter((q) => questToday(q) !== "done").sort(order),
    done: s.quests.filter((q) => questToday(q) === "done").sort(order),
  }), [s.quests]);
  const [hidePair, setHidePair] = useState(() => { try { return !!localStorage.getItem("cq-pair-later"); } catch { return false; } });
  const unseen = unseenQuests(s, s.me), asks = asksFor(s, s.me);
  const other = s.players.find((p) => p.id !== s.me)?.id ?? s.me;
  const isNew = !!editing && !s.quests.some((q) => q.id === editing.id);

  const create = () => {
    setSharing(null);
    setEditing({ id: uid(), emoji: "📜", title: "", detail: "", doer: other, giver: s.me, repeat: "once", rewardText: "", stamps: 0, cardId: "", rewards: [] });
  };
  const finish = (saved: Quest | null, wasNew: boolean) => {
    setEditing(null);
    if (!saved || !wasNew) return;
    setFresh((f) => new Set(f).add(saved.id));
    setSharing(saved);
  };
  const form = editing && <QuestForm key={editing.id} ctx={ctx} initial={editing} onDone={finish} />;
  const item = (q: Quest) => (editing?.id === q.id ? form
    : <QuestItem key={q.id} ctx={ctx} q={q} fresh={fresh.has(q.id)} onEdit={() => { setSharing(null); setEditing(q); }} onShare={() => { setEditing(null); setSharing(q); }} />);

  return (
    <>
      {asks.length > 0 && (
        <section className="panel todo" aria-labelledby="todo-h">
          <h2 id="todo-h">🔔 {t.waitingYou} <span className="count-num">{asks.length}</span></h2>
          <ul>
            {asks.map((a) => (
              <li key={a.id}>
                <span className="grow"><b>{askTitle(ctx, a)}</b><span className="muted small">{a.text}</span></span>
                <button className="primary" onClick={() => ctx.openAsk(a.id)}>{t.open}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {unseen.length > 0 && (
        <div className={`news${unseen.some((q) => q.urgent) ? " urgent" : ""}`} role="status">
          <Icon name="letter" size={24} />
          <p className="grow"><b>{fmt(t.newFrom, { name: player(s, unseen[0].by ?? other).name })}</b><br />
            {unseen.length === 1 ? `${unseen[0].urgent ? "🚨 " : ""}${unseen[0].title}` : fmt(t.newCount, { n: unseen.length })}</p>
          <button className="small" onClick={() => ctx.update((x) => markSeen(x, s.me))}>{t.gotIt}</button>
        </div>
      )}
      {!ctx.pair.key && !hidePair && asks.length === 0 && unseen.length === 0 && (
        <div className="news">
          <p className="grow small">{t.pairBanner}</p>
          <button className="small" onClick={() => ctx.go("settings")}>🔗 {t.pairGo}</button>
          <button className="ghost small" aria-label={t.later} onClick={() => { setHidePair(true); try { localStorage.setItem("cq-pair-later", "1"); } catch { /* optional */ } }}><Icon name="close" size={18} /></button>
        </div>
      )}
      {isNew ? form : <button className="primary wide big" onClick={create}><Icon name="plus" /> {t.newQuest}</button>}
      {sharing && <ShareCard key={sharing.id} ctx={ctx} q={sharing} onClose={() => setSharing(null)} />}
      {s.quests.length === 0 && !editing && <p className="panel state muted">{t.questsEmpty}</p>}
      {active.length > 0 && (
        <section><h2 className="sec">{t.questsOpen} <span className="count-num">{active.length}</span></h2><div className="list">{active.map(item)}</div></section>
      )}
      {done.length > 0 && (
        <section><h2 className="sec">{t.questsDone} <span className="count-num">{done.length}</span></h2><div className="list">{done.map(item)}</div></section>
      )}
      <details className="history"><summary>{t.history}</summary><Feed ctx={ctx} /></details>
    </>
  );
}

function QuestItem({ ctx, q, fresh, onEdit, onShare }: { ctx: Ctx; q: Quest; fresh: boolean; onEdit: () => void; onShare: () => void }) {
  const { s, t } = ctx;
  const [more, setMore] = useState(false);
  const [sure, setSure] = useState(false);
  const st = questToday(q), was = useRef(st);
  const justDone = st === "done" && was.current !== "done";
  const doer = player(s, q.doer), giver = player(s, q.giver), yes = approver(s, q);
  const ask = (s.asks ?? []).find((a) => a.kind === "quest" && a.ref === q.id && a.state === "wait");
  const gets = questRewards(q).map((r) => rewardLabel(ctx, r)).filter(Boolean);
  const cls = ["quest", `st-${st}`, q.doer === s.me && "mine", q.urgent && st !== "done" && "urgent", fresh && "fresh"].filter(Boolean).join(" ");

  const send = () => ctx.sure({
    emoji: q.emoji, title: t.sureSend, yes: t.yesSend,
    body: yes ? fmt(t.sureSendBody, { title: q.title, name: player(s, yes).name }) : q.title,
    run: () => { ctx.update((x) => sendQuest(x, q.id)); ctx.pop({ emoji: "📨", text: yes ? fmt(t.popSent, { name: player(s, yes).name }) : t.popYes }); },
  });

  return (
    <article className={cls} style={{ "--tilt": `${tilt(q.id)}deg` } as React.CSSProperties}>
      <span className="q-emoji" aria-hidden="true">{q.emoji}</span>
      <div className="grow">
        <div className="q-head">
          <h3>{q.title}</h3>
          {q.urgent && st !== "done" && <span className="chip tag-urgent">🚨 {t.urgent}</span>}
          {q.repeat === "daily" && <span className="chip">{t.daily}</span>}
        </div>
        {q.detail && <p className="q-detail muted small">{q.detail}</p>}
        <p className="q-who small"><Ava p={doer} ink={inkOf(s, q.doer)} size="sm" /> {fmt(t.forWho, { doer: doer.name, giver: giver.name })}</p>
        {gets.length > 0 && <ul className="q-rewards" aria-label={t.rewards}>{gets.map((g, i) => <li key={i}>{g}</li>)}</ul>}
        <div className="q-actions">
          {st === "open" && (q.doer === s.me
            ? <button className="primary" onClick={send}><Icon name="check" size={18} /> {t.sendDone}</button>
            : <span className="muted small">{fmt(t.waitingDoer, { name: doer.name })}</span>)}
          {st === "waiting" && ask && <AskLine ctx={ctx} a={ask} />}
          <span className="push q-tools">
            {st !== "waiting" && <button className="ghost small" onClick={onEdit}>✏️ {t.edit}</button>}
            <button className="ghost small more-btn" aria-expanded={more} aria-label={t.moreActions} onClick={() => setMore(!more)}>⋯</button>
          </span>
        </div>
        {more && (
          <div className="q-actions q-more">
            {st !== "done" && <button className="small" onClick={onShare}><Icon name="share" size={18} /> {t.shareBtn}</button>}
            <button className={`ghost small${sure ? " danger" : ""}`} onBlur={() => setSure(false)}
              onClick={() => (sure ? ctx.update((x) => deleteQuest(x, q.id)) : setSure(true))}>{sure ? t.sure : t.del}</button>
          </div>
        )}
      </div>
      {st === "done" && <span className={`postmark${justDone ? " fresh" : ""}`} aria-hidden="true">✓<br />{q.repeat === "daily" ? t.doneToday : t.stepDone}</span>}
    </article>
  );
}

type Row = { k: string; r: QuestReward };

/** Name, who, reward. Everything else is folded away. */
function QuestForm({ ctx, initial, onDone }: { ctx: Ctx; initial: Quest; onDone: (saved: Quest | null, isNew: boolean) => void }) {
  const { s, t } = ctx;
  const [q, setQ] = useState<Quest>(initial);
  const [rows, setRows] = useState<Row[]>(() => questRewards(initial).map((r) => ({ k: uid(), r })));
  const [last, setLast] = useState(""); // the reward row added last gets the focus
  const isNew = !s.quests.some((x) => x.id === q.id);
  const [openMore] = useState(() => !isNew && (!!initial.detail || !!initial.urgent || initial.repeat === "daily"));
  const set = (v: Partial<Quest>) => setQ({ ...q, ...v });
  const setRow = (k: string, r: QuestReward) => setRows(rows.map((x) => (x.k === k ? { k, r } : x)));
  const two = s.players.length <= 2;
  // Stamps go on the doer's own cards only (the cards the doer collects), so each card shows once.
  const cardsOf = (doer: string) => { const own = s.cards.filter((c) => c.owner === doer); return own.length ? own : s.cards; };
  const cards = cardsOf(q.doer);
  const pickDoer = (id: string) => {
    set({ doer: id, ...(two || q.giver === id ? { giver: s.players.find((p) => p.id !== id)?.id ?? id } : {}) });
    // Move stamp rows to the new doer's card of the same name.
    const next = cardsOf(id);
    setRows(rows.map((x) => {
      const r = x.r;
      if (r.kind !== "stamps" || next.some((c) => c.id === r.cardId)) return x;
      const was = s.cards.find((c) => c.id === r.cardId);
      const to = next.find((c) => was && c.title === was.title && c.emoji === was.emoji) ?? next[0];
      return { k: x.k, r: { ...r, cardId: to?.id ?? "" } };
    }));
  };

  const add = (kind: QuestReward["kind"]) => {
    const card = cards[0], k = uid();
    const r: QuestReward = kind === "stamps" ? { kind, cardId: card?.id ?? "", n: 1 } : kind === "hearts" ? { kind, n: 3 } : { kind, text: "" };
    setRows([...rows, { k, r }]);
    setLast(k);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.title.trim()) return;
    const rewards = rows.map(({ r }) => (r.kind === "coupon" || r.kind === "gift" ? { ...r, text: r.text.trim() } : r))
      .filter((r) => !("text" in r) || r.text);
    const out: Quest = { ...q, title: q.title.trim(), detail: q.detail.trim(), rewards, stamps: 0, cardId: "", rewardText: "", by: isNew ? s.me : q.by };
    ctx.update((x) => upsertQuest(x, out));
    if (!isNew) ctx.toast(t.saved);
    onDone(out, isNew);
  };

  return (
    <form className="panel form pop" aria-label={isNew ? t.newQuest : t.editQuest} onSubmit={submit}
      onKeyDown={(e) => { if (e.key === "Escape") onDone(null, false); }}>
      <h2>{isNew ? t.newQuest : t.editQuest}</h2>
      <label className="field"><span>{t.questTitle}</span>
        <input required autoFocus={isNew} value={q.title} maxLength={80} enterKeyHint="done" placeholder={t.titlePh} onChange={(e) => set({ title: e.target.value })} /></label>

      <fieldset className="who-pick"><legend>{t.doer}</legend>
        {s.players.map((p) => (
          <label key={p.id} className={q.doer === p.id ? "on" : ""}>
            <input type="radio" name="doer" checked={q.doer === p.id} onChange={() => pickDoer(p.id)} />
            <Ava p={p} ink={inkOf(s, p.id)} size="sm" /> <span>{p.name}</span>
          </label>
        ))}
      </fieldset>
      {!two && (
        <label className="field"><span>{t.giver}</span>
          <select value={q.giver} onChange={(e) => set({ giver: e.target.value })}>
            {s.players.filter((p) => p.id !== q.doer).map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select></label>
      )}

      <div className="field"><span>{t.rewards}</span>
        {rows.length > 0 && (
          <div className="reward-list">
            {rows.map(({ k, r }) => (
              <div className="reward-row" key={k}>
                <span className="rk" aria-hidden="true">{RK_EMOJI[r.kind]}</span>
                <div className="grow reward-in">
                  {r.kind === "stamps" && (cards.length > 1
                    ? <select aria-label={t.rewardCard} value={r.cardId} onChange={(e) => setRow(k, { ...r, cardId: e.target.value })}>
                        {!cards.some((c) => c.id === r.cardId) && <option value={r.cardId} disabled>—</option>}
                        {cards.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.title}</option>)}
                      </select>
                    : <b>{cards[0] ? `${cards[0].emoji} ${cards[0].title}` : t.rkStamps}</b>)}
                  {r.kind === "hearts" && <b>{t.rkHearts}</b>}
                  {(r.kind === "stamps" || r.kind === "hearts") && <Stepper value={r.n} label={t.count} onChange={(n) => setRow(k, { ...r, n })} />}
                  {(r.kind === "coupon" || r.kind === "gift") && (
                    <input aria-label={r.kind === "coupon" ? t.rkCoupon : t.rkGift} autoFocus={k === last} maxLength={80} value={r.text}
                      placeholder={r.kind === "coupon" ? t.couponPh : t.giftPh} onChange={(e) => setRow(k, { ...r, text: e.target.value })} />
                  )}
                </div>
                <button type="button" className="ghost small" aria-label={t.removeReward} onClick={() => setRows(rows.filter((x) => x.k !== k))}><Icon name="close" size={18} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="add-rewards">
          {(["stamps", "hearts", "coupon", "gift"] as const).map((kind) => (
            <button type="button" key={kind} className="small" disabled={kind === "stamps" && s.cards.length === 0} onClick={() => add(kind)}>
              ＋ {RK_EMOJI[kind]} {{ stamps: t.rkStamps, hearts: t.rkHearts, coupon: t.rkCoupon, gift: t.rkGift }[kind]}
            </button>
          ))}
        </div>
      </div>

      <details className="form-more" open={openMore}>
        <summary>{t.moreOptions} <span className="muted small">{q.emoji} · {t[q.repeat]}{q.urgent ? ` · 🚨 ${t.urgent}` : ""}</span></summary>
        <div className="form">
          <div className="emoji-pick" role="radiogroup" aria-label={t.emoji}>
            {EMOJIS.map((e) => (
              <button type="button" key={e} role="radio" aria-checked={q.emoji === e} className={q.emoji === e ? "on" : ""} onClick={() => set({ emoji: e })}>{e}</button>
            ))}
          </div>
          <label className="field"><span>{t.questDetail}</span>
            <textarea rows={2} value={q.detail} maxLength={300} onChange={(e) => set({ detail: e.target.value })} /></label>
          <fieldset className="seg"><legend>{t.repeat}</legend>
            {(["once", "daily"] as const).map((r) => (
              <label key={r} className={q.repeat === r ? "on" : ""}>
                <input type="radio" name="repeat" checked={q.repeat === r} onChange={() => set({ repeat: r })} />{t[r]}
              </label>
            ))}
          </fieldset>
          <label className={`check urgent-check${q.urgent ? " on" : ""}`}>
            <input type="checkbox" checked={!!q.urgent} onChange={(e) => set({ urgent: e.target.checked })} />🚨 {t.urgentLabel}
          </label>
        </div>
      </details>

      <div className="form-end">
        <button type="submit" className="primary big">{t.save}</button>
        <button type="button" className="big" onClick={() => onDone(null, false)}>{t.cancel}</button>
      </div>
    </form>
  );
}

function ShareCard({ ctx, q, onClose }: { ctx: Ctx; q: Quest; onClose: () => void }) {
  const { s, t } = ctx;
  const toId = q.doer !== s.me ? q.doer : q.giver !== s.me ? q.giver : s.players.find((p) => p.id !== s.me)?.id ?? s.me;
  const to = player(s, toId), link = questLink(q);
  return (
    <section className="panel share pop" aria-labelledby="share-h">
      <h2 id="share-h" tabIndex={-1} ref={(e) => e?.focus({ preventScroll: true })}><Ava p={to} ink={inkOf(s, toId)} size="sm" /> {fmt(t.shareTitle, { name: to.name })}</h2>
      <p className="muted small">{ctx.pair.key ? t.sharePaired : t.shareHint}</p>
      <ShareButtons ctx={ctx} link={link} mail={emailOf(s, toId) ?? ""} post
        text={fmt(t.emailBody, { name: player(s, s.me).name, title: q.title, link })} subject={fmt(t.emailSubject, { title: q.title })} />
      <button className="ghost" onClick={onClose}>{t.later}</button>
    </section>
  );
}
