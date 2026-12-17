import { useState } from "react";
import type { Ctx } from "./App";
import { fmt } from "./text";
import { deleteQuest, player, questToday, setQuestState, uid, upsertQuest, type Quest } from "./store";
import { burst, confetti } from "./fx";

const EMOJIS = ["📜", "🎯", "🧹", "🍳", "📚", "💪", "🛒", "💌", "🌙", "🎮", "🚶", "🫶"];

export function QuestsView({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const [editing, setEditing] = useState<Quest | null>(null);
  const daily = s.quests.filter((q) => q.repeat === "daily");
  const open = s.quests.filter((q) => q.repeat === "once" && questToday(q) !== "done");
  const done = s.quests.filter((q) => q.repeat === "once" && questToday(q) === "done");

  const blank = (): Quest => {
    const other = s.players.find((p) => p.id !== s.me)?.id ?? s.me;
    return { id: uid(), emoji: "📜", title: "", detail: "", doer: other, giver: s.me, repeat: "once", rewardText: "", stamps: 1, cardId: s.cards.find((c) => c.owner === other)?.id ?? "" };
  };

  return (
    <>
      {editing ? (
        <QuestForm ctx={ctx} initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <button className="primary wide big" onClick={() => setEditing(blank())}>＋ {t.newQuest}</button>
      )}
      {s.quests.length === 0 && <p className="panel state muted">{t.questsEmpty}</p>}
      {[[t.questsDaily, daily], [t.questsOpen, open], [t.questsDone, done]].map(([title, list]) =>
        (list as Quest[]).length > 0 && (
          <section key={title as string}>
            <h2 className="sec">{title as string}</h2>
            <div className="list">
              {(list as Quest[]).map((q) => <QuestItem key={q.id} ctx={ctx} q={q} onEdit={() => setEditing(q)} />)}
            </div>
          </section>
        ))}
    </>
  );
}

export function QuestItem({ ctx, q, compact, onEdit }: { ctx: Ctx; q: Quest; compact?: boolean; onEdit?: () => void }) {
  const { s, t } = ctx;
  const [sure, setSure] = useState(false);
  const st = questToday(q);
  const doer = player(s, q.doer);
  const giver = player(s, q.giver);
  const card = s.cards.find((c) => c.id === q.cardId);
  const reward = [card && q.stamps > 0 ? `${card.emoji} ${card.title} +${q.stamps}` : "", q.rewardText ? `🎁 ${q.rewardText}` : ""].filter(Boolean).join(" · ");

  const approve = (el: HTMLElement) => {
    ctx.update((x) => setQuestState(x, q, "done"));
    burst(el, ["🏆", "⭐", q.emoji, "💖"], 22);
    confetti(50);
    ctx.toast(fmt(t.questDoneMsg, { title: q.title }));
  };

  return (
    <article className={`quest st-${st}`}>
      <div className="q-emoji" aria-hidden="true">{st === "done" ? "✅" : q.emoji}</div>
      <div className="grow">
        <h3>{q.title}</h3>
        {!compact && q.detail && <p className="muted small">{q.detail}</p>}
        <p className="small">{fmt(t.forWho, { doer: `${doer.emoji} ${doer.name}`, giver: `${giver.emoji} ${giver.name}` })}</p>
        {reward && <p className="q-reward small">{reward}</p>}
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
          ) : <span className="chip wait">⏳ {fmt(t.waitingFor, { name: giver.name })}</span>)}
          {st === "done" && <span className="chip ok">🏆 {q.repeat === "daily" ? t.doneToday : t.questsDone}</span>}
          {!compact && onEdit && <button className="ghost small" onClick={onEdit}>{t.edit}</button>}
          {!compact && (
            <button className={`ghost small ${sure ? "danger" : ""}`} onBlur={() => setSure(false)}
              onClick={() => (sure ? ctx.update((x) => deleteQuest(x, q.id)) : setSure(true))}>
              {sure ? t.sure : t.del}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function QuestForm({ ctx, initial, onDone }: { ctx: Ctx; initial: Quest; onDone: () => void }) {
  const { s, t } = ctx;
  const [q, setQ] = useState<Quest>(initial);
  const set = <K extends keyof Quest>(k: K, v: Quest[K]) => setQ({ ...q, [k]: v });
  const valid = q.title.trim().length > 0;
  return (
    <form className="panel form pop" onSubmit={(e) => {
      e.preventDefault();
      if (!valid) return;
      ctx.update((x) => upsertQuest(x, { ...q, title: q.title.trim() }));
      onDone();
    }}>
      <h2>{s.quests.some((x) => x.id === q.id) ? t.editQuest : t.newQuest}</h2>
      <div className="emoji-pick" role="radiogroup" aria-label={t.emoji}>
        {EMOJIS.map((e) => (
          <button type="button" key={e} role="radio" aria-checked={q.emoji === e} className={q.emoji === e ? "on" : ""} onClick={() => set("emoji", e)}>{e}</button>
        ))}
      </div>
      <label className="field"><span>{t.questTitle}</span>
        <input required value={q.title} maxLength={80} onChange={(e) => set("title", e.target.value)} /></label>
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
      <div className="row2">
        <label className="field"><span>{t.rewardCard}</span>
          <select value={q.cardId} onChange={(e) => set("cardId", e.target.value)}>
            <option value="">{t.none}</option>
            {s.cards.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.title}</option>)}
          </select></label>
        <label className="field"><span>{t.rewardStamps}</span>
          <input type="number" min={0} max={20} value={q.stamps} disabled={!q.cardId}
            onChange={(e) => set("stamps", Math.max(0, Math.min(20, Number(e.target.value) || 0)))} /></label>
      </div>
      <label className="field"><span>{t.rewardText}</span>
        <input value={q.rewardText} maxLength={80} onChange={(e) => set("rewardText", e.target.value)} /></label>
      <div className="q-actions">
        <button type="submit" className="primary" disabled={!valid}>{t.save}</button>
        <button type="button" onClick={onDone}>{t.cancel}</button>
      </div>
    </form>
  );
}
