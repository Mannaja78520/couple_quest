// The quest page: new-quest banner, the list, the form (with many reward kinds) and the send card.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Feed, type Ctx } from "./App";
import { fmt } from "./text";
import {
  deleteQuest, emailOf, markSeen, player, questLink, questRewards, questToday, setQuestState, uid, unseenQuests, upsertQuest,
  type Quest, type QuestReward,
} from "./store";
import { burst, confetti } from "./fx";
import { Ava, Icon, inkOf, tilt } from "./ui";

const EMOJIS = ["📜", "🎯", "🧹", "🍳", "📚", "💪", "🛒", "💌", "🌙", "🎮", "🚶", "🫶"];
const RK_EMOJI = { stamps: "🎫", hearts: "💗", coupon: "🎟️", gift: "🎁" } as const;
const order = (a: Quest, b: Quest) => Number(!!b.urgent) - Number(!!a.urgent) || (b.createdAt ?? 0) - (a.createdAt ?? 0);

export function QuestsView({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const [editing, setEditing] = useState<Quest | null>(null);
  const [sharing, setSharing] = useState<Quest | null>(null);
  const unseen = unseenQuests(s, s.me);
  // Quests that are new when the page opens get a short "landing" entrance, once.
  const [fresh, setFresh] = useState(() => new Set(unseen.map((q) => q.id)));
  const active = s.quests.filter((q) => questToday(q) !== "done").sort(order);
  const done = s.quests.filter((q) => questToday(q) === "done").sort(order);

  const blank = (): Quest => {
    const other = s.players.find((p) => p.id !== s.me)?.id ?? s.me;
    return { id: uid(), emoji: "📜", title: "", detail: "", doer: other, giver: s.me, repeat: "once", rewardText: "", stamps: 0, cardId: "", rewards: [] };
  };
  const from = unseen[0] && player(s, unseen[0].by ?? "");

  return (
    <>
      {unseen.length > 0 && (
        <div className={`news${unseen.some((q) => q.urgent) ? " urgent" : ""}`} role="status">
          <Icon name="letter" size={24} />
          <p className="grow">
            {unseen.length === 1
              ? <><b>{fmt(t.newFrom, { name: from?.name ?? "" })}</b><br />{unseen[0].urgent ? `🚨 ` : ""}{unseen[0].title}</>
              : <b>{fmt(t.newCount, { n: unseen.length })}</b>}
          </p>
          <button className="small" onClick={() => ctx.update((x) => markSeen(x, s.me))}>{t.gotIt}</button>
        </div>
      )}

      {sharing ? (
        <ShareCard ctx={ctx} q={sharing} onClose={() => setSharing(null)} />
      ) : editing ? (
        <QuestForm ctx={ctx} initial={editing} onDone={(saved, isNew) => {
          setEditing(null);
          if (saved && isNew) { setFresh((f) => new Set(f).add(saved.id)); setSharing(saved); }
        }} />
      ) : (
        <button className="primary wide big" onClick={() => setEditing(blank())}><Icon name="plus" /> {t.newQuest}</button>
      )}

      {s.quests.length === 0 && <p className="panel state muted">{t.questsEmpty}</p>}
      {active.length > 0 && (
        <section>
          <h2 className="sec">{t.questsOpen} <span className="count-num">{active.length}</span></h2>
          <div className="list">
            {active.map((q) => <QuestItem key={q.id} ctx={ctx} q={q} fresh={fresh.has(q.id)} onEdit={() => setEditing(q)} onShare={() => setSharing(q)} />)}
          </div>
        </section>
      )}
      {done.length > 0 && (
        <section>
          <h2 className="sec">{t.questsDone} <span className="count-num">{done.length}</span></h2>
          <div className="list">
            {done.map((q) => <QuestItem key={q.id} ctx={ctx} q={q} onEdit={() => setEditing(q)} onShare={() => setSharing(q)} />)}
          </div>
        </section>
      )}

      <details className="history">
        <summary>{t.history}</summary>
        <Feed ctx={ctx} />
      </details>
    </>
  );
}

function rewardLabel(ctx: Ctx, r: QuestReward) {
  if (r.kind === "stamps") {
    const c = ctx.s.cards.find((x) => x.id === r.cardId);
    return c ? `${c.emoji} ${c.title} +${r.n}` : "";
  }
  if (r.kind === "hearts") return `${RK_EMOJI.hearts} +${r.n}`;
  return r.text ? `${RK_EMOJI[r.kind]} ${r.text}` : "";
}

function QuestItem({ ctx, q, fresh, onEdit, onShare }: { ctx: Ctx; q: Quest; fresh?: boolean; onEdit: () => void; onShare: () => void }) {
  const { s, t } = ctx;
  const [sure, setSure] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const st = questToday(q);
  const doer = player(s, q.doer);
  const giver = player(s, q.giver);
  const rewards = questRewards(q).map((r) => rewardLabel(ctx, r)).filter(Boolean);
  const step = st === "open" ? 0 : st === "waiting" ? 1 : 2;

  const approve = (el: HTMLElement) => {
    ctx.update((x) => setQuestState(x, q, "done"));
    setJustDone(true);
    burst(el, ["🏆", "⭐", q.emoji, "💖"], 22);
    confetti(40);
    ctx.toast(fmt(t.questDoneMsg, { title: q.title }));
  };

  const cls = ["quest", `st-${st}`, q.doer === s.me && "mine", q.urgent && st !== "done" && "urgent", fresh && "fresh"].filter(Boolean).join(" ");
  return (
    <article className={cls} style={{ "--tilt": `${tilt(q.id)}deg` } as CSSProperties}>
      <div className="q-emoji" aria-hidden="true">{q.emoji}</div>
      <div className="grow">
        <div className="q-head">
          <h3>{q.title}</h3>
          {q.urgent && st !== "done" && <span className="chip tag-urgent">🚨 {t.urgent}</span>}
          {q.repeat === "daily" && <span className="chip">{t.daily}</span>}
        </div>
        {q.detail && <p className="q-detail muted small">{q.detail}</p>}
        <p className="q-who small">
          <Ava p={doer} ink={inkOf(s, q.doer)} size="sm" />
          {fmt(t.forWho, { doer: doer.name, giver: giver.name })}
        </p>
        {rewards.length > 0 && <ul className="q-rewards" aria-label={t.rewardCard}>{rewards.map((r, i) => <li key={i}>{r}</li>)}</ul>}
        <ol className="track" style={{ "--p": step / 2 } as CSSProperties}>
          {[t.stepOpen, t.stepSent, t.stepDone].map((label, i) => (
            <li key={label} className={i <= step ? "on" : ""} aria-current={i === step ? "step" : undefined}>{label}</li>
          ))}
        </ol>
        <div className="q-actions">
          {st === "open" && (s.me === q.doer
            ? <button className="primary" onClick={(e) => { ctx.update((x) => setQuestState(x, q, "waiting")); burst(e.currentTarget, ["📨", "✨"], 10); }}>{t.sendDone}</button>
            : s.me === q.giver
              ? <button onClick={(e) => approve(e.currentTarget)}>{t.approve}</button>
              : null)}
          {st === "waiting" && (s.me === q.giver ? (
            <>
              <button className="primary" onClick={(e) => approve(e.currentTarget)}>{t.approve}</button>
              <button onClick={() => ctx.update((x) => setQuestState(x, q, "open"))}>{t.reject}</button>
            </>
          ) : <span className="chip wait"><Icon name="clock" size={14} /> {fmt(t.waitingFor, { name: giver.name })}</span>)}
          <span className="push">
            {st !== "done" && <button className="ghost small" onClick={onShare} aria-label={t.shareBtn} title={t.shareBtn}><Icon name="parcel" size={18} /></button>}
            <button className="ghost small" onClick={onEdit}>{t.edit}</button>
            <button className={`ghost small${sure ? " danger" : ""}`} onBlur={() => setSure(false)}
              onClick={() => (sure ? ctx.update((x) => deleteQuest(x, q.id)) : setSure(true))}>
              {sure ? t.sure : t.del}
            </button>
          </span>
        </div>
      </div>
      {st === "done" && (
        <span className={`postmark${justDone ? " fresh" : ""}`} aria-hidden="true">✓<br />{q.repeat === "daily" ? t.doneToday : t.stepDone}</span>
      )}
    </article>
  );
}

type Row = { k: string; r: QuestReward };

function QuestForm({ ctx, initial, onDone }: { ctx: Ctx; initial: Quest; onDone: (saved: Quest | null, isNew: boolean) => void }) {
  const { s, t } = ctx;
  const [q, setQ] = useState<Quest>(initial);
  const [rows, setRows] = useState<Row[]>(() => questRewards(initial).map((r) => ({ k: uid(), r })));
  const isNew = !s.quests.some((x) => x.id === q.id);
  const set = <K extends keyof Quest>(k: K, v: Quest[K]) => setQ({ ...q, [k]: v });
  const setRow = (k: string, r: QuestReward) => setRows(rows.map((x) => (x.k === k ? { k, r } : x)));
  const valid = q.title.trim().length > 0;
  const clampN = (v: string) => Math.max(1, Math.min(20, Math.round(Number(v) || 1)));

  const add = (kind: QuestReward["kind"]) => {
    const card = s.cards.find((c) => c.owner === q.doer) ?? s.cards[0];
    const r: QuestReward = kind === "stamps" ? { kind, cardId: card?.id ?? "", n: 1 } : kind === "hearts" ? { kind, n: 3 } : { kind, text: "" };
    setRows([...rows, { k: uid(), r }]);
  };

  return (
    <form className="panel form pop" onKeyDown={(e) => { if (e.key === "Escape") onDone(null, false); }} onSubmit={(e) => {
      e.preventDefault();
      if (!valid) return;
      const rewards = rows.map((x) => x.r).filter((r) => (r.kind === "coupon" || r.kind === "gift" ? r.text.trim() : true))
        .map((r) => (r.kind === "coupon" || r.kind === "gift" ? { ...r, text: r.text.trim() } : r));
      const out: Quest = { ...q, title: q.title.trim(), detail: q.detail.trim(), rewards, stamps: 0, cardId: "", rewardText: "" };
      ctx.update((x) => upsertQuest(x, out));
      onDone({ ...out, by: isNew ? s.me : out.by }, isNew);
    }}>
      <h2>{isNew ? t.newQuest : t.editQuest}</h2>
      <div className="emoji-pick" role="radiogroup" aria-label={t.emoji}>
        {EMOJIS.map((e) => (
          <button type="button" key={e} role="radio" aria-checked={q.emoji === e} className={q.emoji === e ? "on" : ""} onClick={() => set("emoji", e)}>{e}</button>
        ))}
      </div>
      <label className="field"><span>{t.questTitle}</span>
        <input required autoFocus={isNew} value={q.title} maxLength={80} enterKeyHint="next" onChange={(e) => set("title", e.target.value)} /></label>
      <label className="field"><span>{t.questDetail}</span>
        <textarea rows={2} value={q.detail} maxLength={300} onChange={(e) => set("detail", e.target.value)} /></label>
      <div className="row2">
        <label className="field"><span>{t.doer}</span>
          <select value={q.doer} onChange={(e) => set("doer", e.target.value)}>
            {s.players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select></label>
        <label className="field"><span>{t.giver}</span>
          <select value={q.giver} onChange={(e) => set("giver", e.target.value)}>
            {s.players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select></label>
      </div>
      <fieldset className="seg"><legend>{t.repeat}</legend>
        {(["once", "daily"] as const).map((r) => (
          <label key={r} className={q.repeat === r ? "on" : ""}>
            <input type="radio" name="repeat" checked={q.repeat === r} onChange={() => set("repeat", r)} />{t[r]}
          </label>
        ))}
      </fieldset>
      <label className={`check urgent-check${q.urgent ? " on" : ""}`}>
        <input type="checkbox" checked={!!q.urgent} onChange={(e) => set("urgent", e.target.checked)} />🚨 {t.urgentLabel}
      </label>

      <h3 className="sec">{t.addRewardKind}</h3>
      <div className="reward-list">
        {rows.length === 0 && <p className="hint small">{t.noRewardYet}</p>}
        {rows.map(({ k, r }) => (
          <div className="reward-row" key={k}>
            <span className="rk" aria-hidden="true">{RK_EMOJI[r.kind]}</span>
            {r.kind === "stamps" && (<>
              <label className="field"><span>{t.rewardCard}</span>
                <select value={r.cardId} onChange={(e) => setRow(k, { ...r, cardId: e.target.value })}>
                  {s.cards.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.title}</option>)}
                </select></label>
              <label className="field num-field"><span>{t.rewardStamps}</span>
                <input type="number" inputMode="numeric" min={1} max={20} value={r.n} onChange={(e) => setRow(k, { ...r, n: clampN(e.target.value) })} /></label>
            </>)}
            {r.kind === "hearts" && (
              <label className="field num-field"><span>{t.rkHearts}</span>
                <input type="number" inputMode="numeric" min={1} max={20} value={r.n} onChange={(e) => setRow(k, { ...r, n: clampN(e.target.value) })} /></label>
            )}
            {(r.kind === "coupon" || r.kind === "gift") && (
              <label className="field"><span>{r.kind === "coupon" ? t.rkCoupon : t.rkGift}</span>
                <input value={r.text} maxLength={80} placeholder={r.kind === "coupon" ? t.couponPh : t.giftPh}
                  onChange={(e) => setRow(k, { ...r, text: e.target.value })} /></label>
            )}
            <button type="button" className="ghost small" aria-label={t.removeReward} title={t.removeReward}
              onClick={() => setRows(rows.filter((x) => x.k !== k))}><Icon name="close" size={18} /></button>
          </div>
        ))}
      </div>
      <div className="add-rewards">
        {(["stamps", "hearts", "coupon", "gift"] as const).map((kind) => (
          <button type="button" key={kind} className="small" disabled={kind === "stamps" && s.cards.length === 0} onClick={() => add(kind)}>
            ＋ {RK_EMOJI[kind]} {t[kind === "stamps" ? "rkStamps" : kind === "hearts" ? "rkHearts" : kind === "coupon" ? "rkCoupon" : "rkGift"]}
          </button>
        ))}
      </div>
      <div className="q-actions">
        <button type="submit" className="primary" disabled={!valid}>{t.save}</button>
        <button type="button" onClick={() => onDone(null, false)}>{t.cancel}</button>
      </div>
    </form>
  );
}

/** After a quest is made: send it to the partner. No server, so the link carries the quest. */
function ShareCard({ ctx, q, onClose }: { ctx: Ctx; q: Quest; onClose: () => void }) {
  const { s, t } = ctx;
  const [showLink, setShowLink] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  const toId = q.doer !== s.me ? q.doer : q.giver !== s.me ? q.giver : s.players.find((p) => p.id !== s.me)?.id ?? q.doer;
  const to = player(s, toId);
  const me = player(s, s.me);
  const link = questLink(q);
  const body = fmt(t.emailBody, { name: me.name, title: q.title, link });
  const subject = fmt(t.emailSubject, { title: q.title });
  const mail = emailOf(s, toId) ?? "";
  const canShare = typeof navigator.share === "function";

  useEffect(() => { head.current?.focus(); }, []);

  const copy = () => {
    if (!navigator.clipboard) { setShowLink(true); ctx.toast(t.copyFail); return; }
    navigator.clipboard.writeText(link).then(() => ctx.toast(t.linkCopied), () => { setShowLink(true); ctx.toast(t.copyFail); });
  };

  return (
    <section className="panel share pop" aria-labelledby="share-h">
      <h2 id="share-h" ref={head} tabIndex={-1} className="q-who">
        <Ava p={to} ink={inkOf(s, toId)} size="sm" /> {fmt(t.shareTitle, { name: to.name })}
      </h2>
      <p className="muted small">{t.shareHint}</p>
      <div className="share-actions">
        {canShare && (
          <button className="primary" onClick={() => navigator.share({ title: subject, text: body }).catch(() => {})}>
            <Icon name="parcel" /> {t.shareBtn}
          </button>
        )}
        <a className={`btn${canShare ? "" : " primary"}`} href={`https://line.me/R/msg/text/?${encodeURIComponent(body)}`} target="_blank" rel="noopener noreferrer">💬 {t.sendLine}</a>
        <a className="btn" href={`mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}><Icon name="letter" /> {t.sendEmail}</a>
        <button onClick={copy}><Icon name="copy" /> {t.copyLink}</button>
      </div>
      {showLink && <input readOnly value={link} aria-label={t.copyLink} onFocus={(e) => e.currentTarget.select()} />}
      <button className="ghost" onClick={onClose}>{t.later}</button>
    </section>
  );
}
