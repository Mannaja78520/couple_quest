import { useState } from "react";
import type { Ctx } from "./App";
import { LANGS, type Lang } from "./text";
import {
  clearSaved, deleteCard, exportCode, fetchConfig, fromConfig, importCode, mergeConfig, uid, upsertCard,
  type CardType, type Reward,
} from "./store";

export function SettingsView({ ctx, lang, setLang }: { ctx: Ctx; lang: Lang; setLang: (l: Lang) => void }) {
  const { s, t } = ctx;
  const [rules, setRules] = useState(s.rules.join("\n"));
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <section className="panel form">
        <h2>{t.players}</h2>
        {s.players.map((p, i) => (
          <div key={p.id} className="row2 player-row">
            <label className="field emoji-field"><span>{t.emoji}</span>
              <input value={p.emoji} maxLength={4} onChange={(e) => ctx.update((x) => ({ ...x, players: x.players.map((y, j) => j === i ? { ...y, emoji: e.target.value } : y) }))} /></label>
            <label className="field grow"><span>{t.name}</span>
              <input value={p.name} maxLength={30} onChange={(e) => ctx.update((x) => ({ ...x, players: x.players.map((y, j) => j === i ? { ...y, name: e.target.value } : y) }))} /></label>
          </div>
        ))}
        <label className="field"><span>{t.language}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {Object.entries(LANGS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select></label>
      </section>

      <section className="panel form">
        <h2>{t.rulesEdit}</h2>
        <textarea rows={6} value={rules} onChange={(e) => setRules(e.target.value)}
          onBlur={() => ctx.update((x) => ({ ...x, rules: rules.split("\n").map((r) => r.trim()).filter(Boolean) }))} />
      </section>

      <section className="panel form">
        <h2>{t.cardsEdit}</h2>
        {s.cards.map((c) => (
          <div key={c.id} className="edit-card" style={{ borderColor: c.color }}>
            <button className="ghost wide left" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              {c.emoji} {c.title} <span className="muted">{open === c.id ? "▲" : "▼"}</span>
            </button>
            {open === c.id && <CardEditor ctx={ctx} card={c} />}
          </div>
        ))}
        <button onClick={() => {
          const id = uid();
          const owner = s.me;
          const giver = s.players.find((p) => p.id !== owner)?.id ?? owner;
          ctx.update((x) => upsertCard(x, { id, title: "🆕", emoji: "⭐", owner, giver, slots: 5, color: "#e64980", howToEarn: "", rewards: [] }));
          setOpen(id);
        }}>＋ {t.addCard}</button>
      </section>

      <DataPanel ctx={ctx} />
    </>
  );
}

function CardEditor({ ctx, card }: { ctx: Ctx; card: CardType }) {
  const { s, t } = ctx;
  const [sure, setSure] = useState(false);
  const set = (patch: Partial<CardType>) => ctx.update((x) => upsertCard(x, { ...card, ...patch }));
  const setR = (i: number, patch: Partial<Reward>) => set({ rewards: card.rewards.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <div className="card-editor pop">
      <div className="row2">
        <label className="field emoji-field"><span>{t.emoji}</span>
          <input value={card.emoji} maxLength={4} onChange={(e) => set({ emoji: e.target.value })} /></label>
        <label className="field grow"><span>{t.cardTitle}</span>
          <input value={card.title} maxLength={40} onChange={(e) => set({ title: e.target.value })} /></label>
      </div>
      <div className="row2">
        <label className="field"><span>{t.slots}</span>
          <input type="number" min={1} max={30} value={card.slots} onChange={(e) => set({ slots: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} /></label>
        <label className="field"><span>{t.color}</span>
          <input type="color" value={card.color} onChange={(e) => set({ color: e.target.value })} /></label>
      </div>
      <div className="row2">
        <label className="field"><span>{t.owner}</span>
          <select value={card.owner} onChange={(e) => set({ owner: e.target.value })}>
            {s.players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}</select></label>
        <label className="field"><span>{t.giver}</span>
          <select value={card.giver} onChange={(e) => set({ giver: e.target.value })}>
            {s.players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}</select></label>
      </div>
      <label className="field"><span>{t.howToEarn}</span>
        <input value={card.howToEarn} maxLength={160} onChange={(e) => set({ howToEarn: e.target.value })} /></label>

      <h3>{t.rewards}</h3>
      {card.rewards.map((r, i) => (
        <div key={r.id} className="reward-edit">
          <div className="row2">
            <label className="field emoji-field"><span>{t.emoji}</span>
              <input value={r.emoji} maxLength={4} onChange={(e) => setR(i, { emoji: e.target.value })} /></label>
            <label className="field grow"><span>{t.rewardName}</span>
              <input value={r.name} maxLength={80} onChange={(e) => setR(i, { name: e.target.value })} /></label>
          </div>
          <div className="row2">
            <label className="field"><span>{t.need}</span>
              <input type="number" min={1} max={99} value={r.need} onChange={(e) => setR(i, { need: Math.max(1, Number(e.target.value) || 1) })} /></label>
            <label className="field"><span>&nbsp;</span>
              <select value={r.unit} onChange={(e) => setR(i, { unit: e.target.value as Reward["unit"] })}>
                <option value="stamps">{t.unitStamps}</option><option value="sheets">{t.unitSheets}</option></select></label>
          </div>
          <div className="q-actions">
            <label className="check"><input type="checkbox" checked={r.spend} onChange={(e) => setR(i, { spend: e.target.checked })} /> {t.spend}</label>
            <button className="ghost small" onClick={() => set({ rewards: card.rewards.filter((_, j) => j !== i) })}>{t.del}</button>
          </div>
        </div>
      ))}
      <div className="q-actions">
        <button onClick={() => set({ rewards: [...card.rewards, { id: uid(), emoji: "🎁", name: "", need: Math.min(3, card.slots), unit: "stamps", spend: true }] })}>＋ {t.addReward}</button>
        <button className={`ghost ${sure ? "danger" : ""}`} onBlur={() => setSure(false)}
          onClick={() => (sure ? ctx.update((x) => deleteCard(x, card.id)) : setSure(true))}>{sure ? t.sure : t.del}</button>
      </div>
    </div>
  );
}

function DataPanel({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const [code, setCode] = useState("");
  const [shown, setShown] = useState("");
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");

  const copy = async () => {
    const c = exportCode(s);
    try { await navigator.clipboard.writeText(c); setMsg(t.copied); setShown(""); }
    catch { setShown(c); setMsg(t.copyFail); }
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }));
    a.download = `couple-quest-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = (txt: string) => {
    const next = importCode(txt);
    if (!next) { setMsg(t.badCode); return; }
    ctx.replace(next); setCode(""); setMsg(t.imported);
  };

  return (
    <section className="panel form">
      <h2>{t.data}</h2>
      <div className="q-actions">
        <button className="primary" onClick={copy}>📋 {t.copyCode}</button>
        <button onClick={download}>⬇️ {t.download}</button>
      </div>
      {shown && <textarea readOnly rows={3} value={shown} onFocus={(e) => e.currentTarget.select()} />}
      <label className="field"><span>{t.pasteCode}</span>
        <textarea rows={3} value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <p className="muted small">{t.importWarn}</p>
      <div className="q-actions">
        <button disabled={!code.trim()} onClick={() => doImport(code)}>{t.importBtn}</button>
        <label className="file-btn">📁 JSON
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const f = e.target.files?.[0]; if (f) doImport(await f.text()); e.target.value = "";
          }} /></label>
      </div>
      <div className="q-actions">
        <button onClick={() => fetchConfig().then((c) => { ctx.update((x) => mergeConfig(x, c)); setMsg(t.fileDone); }).catch(() => setMsg(t.loadError))}>
          🔄 {t.useFile}</button>
        <button className={`ghost ${sure ? "danger" : ""}`} onBlur={() => setSure(false)} onClick={() => {
          if (!sure) { setSure(true); return; }
          clearSaved();
          fetchConfig().then((c) => { ctx.replace(fromConfig(c)); setSure(false); setMsg(""); }).catch(() => setMsg(t.loadError));
        }}>{sure ? t.resetSure : t.reset}</button>
      </div>
      {msg && <p className="small" role="status">{msg}</p>}
    </section>
  );
}
