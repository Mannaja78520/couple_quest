import { useState } from "react";
import type { Ctx } from "./App";
import {
  addPlayer, clearSaved, deleteCard, emailOf, exportCode, fetchConfig, fromConfig, hasLogin, importCode, mergeConfig, player, removePlayer,
  setEmail, setLogin, setPush, uid, upsertCard, userTaken, type CardType, type Reward,
} from "./store";
import { Ava, Icon, inkOf, timeAgo } from "./ui";
import { fmt, LANGS, type Lang } from "./text";
import { newSheetLink, SCRIPT_URL } from "./sheet";
import { PairPanel } from "./Share";
import { canNotify, newTopic, notifyBlocked, notifyOn, ntfy, previewOn, PUSH_ON, setNotify, setPreview, topicLink } from "./notify";

export function SettingsView({ ctx }: { ctx: Ctx }) {
  const { s, t, session, lang } = ctx;
  const [rules, setRules] = useState<string | null>(null); // null = not typing, show the saved rules
  const [open, setOpen] = useState<string | null>(null);
  // Edit cards: the same "mine / partner's" switch as the Cards tab. Opens on my own cards.
  const owners = s.players.filter((p) => s.cards.some((c) => c.owner === p.id));
  const [pick, setPick] = useState<string | null>(null); // null = not switched yet, show mine
  const opened = s.cards.find((c) => c.id === open); // the open card stays in view even if its owner changes
  const whose = [opened?.owner, pick, s.me].find((id) => owners.some((p) => p.id === id)) ?? owners[0]?.id ?? s.me;
  // A card whose owner was removed shows on every side, so it can still be edited or deleted.
  const shown = s.cards.filter((c) => c.owner === whose || !s.players.some((p) => p.id === c.owner));

  return (
    <>
      <section className="panel form">
        <h2>{t.general}</h2>
        <div className="gen-row">
          <label className="field"><span>{t.language}</span>
            <select value={lang} onChange={(e) => ctx.setLang(e.target.value as Lang)}>
              {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select></label>
          <button onClick={ctx.logout}>{t.logout}</button>
        </div>
      </section>

      <section className="panel form" id="pair">
        <h2>🔗 {t.pairTitle}</h2>
        <PairPanel ctx={ctx} />
      </section>
      <NotePanel ctx={ctx} />
      {PUSH_ON && <PushPanel ctx={ctx} />}
      <SheetPanel ctx={ctx} />

      <section className="panel form">
        <h2>{session.admin ? t.accounts : t.myAccount}</h2>
        {session.admin ? (
          <>
            <AdminPanel ctx={ctx} />
            {s.players.map((p) => <PersonEditor key={p.id} ctx={ctx} id={p.id} admin />)}
            <button onClick={() => ctx.update(addPlayer)}><Icon name="plus" /> {t.addPerson}</button>
          </>
        ) : <PersonEditor ctx={ctx} id={session.id} />}
        <p className="muted small">{t.lockNote}</p>
      </section>

      <section className="panel form">
        <h2>{t.cardsEdit}</h2>
        {owners.length > 1 && (
          <fieldset className="seg"><legend className="sr">{t.whoseCards}</legend>
            {owners.map((p) => (
              <label key={p.id} className={p.id === whose ? "on" : ""}>
                <input type="radio" name="edit-whose" checked={p.id === whose} onChange={() => { setPick(p.id); setOpen(null); }} />
                <Ava p={p} ink={inkOf(s, p.id)} size="sm" /> {p.id === s.me ? t.mine : fmt(t.cardsOf, { name: p.name })}
              </label>
            ))}
          </fieldset>
        )}
        {shown.map((c) => (
          <div key={c.id} className="edit-card" style={{ borderColor: c.color }}>
            <button className="ghost wide left" aria-expanded={open === c.id} onClick={() => { setPick(whose); setOpen(open === c.id ? null : c.id); }}>
              {c.emoji} {c.title} <span className="muted small">· {player(s, c.owner).name}</span> <span className="muted">{open === c.id ? "▲" : "▼"}</span>
            </button>
            {open === c.id && <CardEditor ctx={ctx} card={c} />}
          </div>
        ))}
        <button onClick={() => {
          const id = uid();
          const owner = whose;
          const giver = s.players.find((p) => p.id !== owner)?.id ?? owner;
          ctx.update((x) => upsertCard(x, { id, title: "🆕", emoji: "⭐", owner, giver, slots: 5, color: "#e64980", howToEarn: "", rewards: [] }));
          setOpen(id);
        }}>＋ {t.addCard}</button>
      </section>

      <details className="panel fold">
        <summary>{t.rulesEdit}</summary>
        <textarea rows={6} aria-label={t.rulesEdit} value={rules ?? s.rules.join("\n")} onChange={(e) => setRules(e.target.value)}
          onBlur={() => {
            if (rules === null) return;
            const next = rules.split("\n").map((r) => r.trim()).filter(Boolean);
            if (next.join("\n") !== s.rules.join("\n")) ctx.update((x) => ({ ...x, rules: next }));
            setRules(null);
          }} />
      </details>

      <DataPanel ctx={ctx} />
    </>
  );
}

/** Turn this device's own notifications on or off. The browser asks for permission, so it must start from a tap. */
function NotePanel({ ctx: { s, t } }: { ctx: Ctx }) {
  const [on, setOn] = useState(notifyOn);
  const [text, setText] = useState(previewOn);
  const other = s.players.find((p) => p.id !== s.me) ?? s.players[0];
  const hint = !canNotify() ? t.noteNone : notifyBlocked() ? t.noteBlocked : t.noteHint;
  return (
    <section className="panel form">
      <h2>🔔 {t.noteTitle}</h2>
      <p className="muted small" role="status">{on ? `✓ ${t.noteIsOn}. ` : ""}{hint}</p>
      {canNotify() && !notifyBlocked() && (
        <button className={on ? "" : "primary"} onClick={() => setNotify(!on).then(setOn, () => setOn(false))}>{on ? t.noteOff : t.noteOn}</button>
      )}
      {on && (
        <label className="check">
          <input type="checkbox" checked={text} onChange={(e) => { setPreview(e.target.checked); setText(e.target.checked); }} />
          <span>{t.notePreview}<br /><span className="muted small">{fmt(t.notePreviewHint, { name: other?.name ?? "" })}</span></span>
        </label>
      )}
    </section>
  );
}

/** Alerts while the app is closed, through the free ntfy app. Each person turns it on for their own phone. */
function PushPanel({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const topic = s.push?.[s.me];
  const other = s.players.find((p) => p.id !== s.me);
  const theirs = other ? s.push?.[other.id] : undefined;
  const copy = (x: string) => navigator.clipboard?.writeText(x).then(() => ctx.toast(t.ntfyCopied), () => ctx.toast(t.chatCopyBad));
  return (
    <section className="panel form">
      <h2>📲 {t.ntfyTitle}</h2>
      <p className="muted small">{t.ntfyHint}</p>
      {topic ? (
        <>
          <ol className="steps small">
            <li>{t.ntfyStep1} <a href="https://ntfy.sh/app" target="_blank" rel="noreferrer">ntfy.sh/app</a></li>
            <li>{t.ntfyStep2}</li>
            <li>{t.ntfyStep3}</li>
          </ol>
          <div className="row2">
            <code className="topic grow">{topic}</code>
            <button className="small" onClick={() => copy(topic)}>{t.ntfyCopy}</button>
          </div>
          <a className="btn" href={topicLink(topic)} target="_blank" rel="noreferrer">{t.ntfyOpen}</a>
          <button onClick={() => ntfy(topic, fmt(t.nPrivMsg, { name: player(s, s.me).name })).then((ok) => ctx.toast(ok ? t.ntfySent : t.ntfyFail))}>{t.ntfyTest}</button>
          <button className="ghost danger-text" onClick={() => ctx.update((x) => setPush(x, x.me, null))}>{t.ntfyOff}</button>
        </>
      ) : (
        <button className="primary" onClick={() => ctx.update((x) => setPush(x, x.me, newTopic()))}>{t.ntfyOn}</button>
      )}
      {other && <p className="muted small">{fmt(theirs ? t.ntfyTheirsOn : t.ntfyTheirsOff, { name: other.name })}</p>}
    </section>
  );
}

/** Keep everything in the couple's own Google Sheet. Set once; the other phone gets the link through the pair. */
function SheetPanel({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const [url, setUrl] = useState("");
  const [bad, setBad] = useState(false);
  const st = ctx.sheet.status;
  const copy = () => fetch("./google-sheet-script.gs", { cache: "no-store" })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then((code) => navigator.clipboard.writeText(code))
    .then(() => ctx.toast(t.sheetCopied), () => ctx.toast(t.copyFail));
  return (
    <section className="panel form" id="sheet">
      <h2>📊 {t.sheetTitle}</h2>
      {!s.sheet ? (
        <>
          <p className="muted small">{t.sheetHint}</p>
          <ol className="steps small">{t.sheetSteps.split("\n").map((x) => <li key={x}>{x.replace(/^\d+\.\s*/, "")}</li>)}</ol>
          <button onClick={copy}><Icon name="copy" /> {t.sheetCopy}</button>
          <form className="form" onSubmit={(e) => {
            e.preventDefault();
            if (!SCRIPT_URL.test(url.trim())) return setBad(true);
            ctx.update((x) => ({ ...x, sheet: newSheetLink(url) }));
            setUrl("");
          }}>
            <label className="field"><span>{t.sheetUrl}</span>
              <input value={url} inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://script.google.com/macros/s/…/exec"
                aria-invalid={bad} onChange={(e) => { setUrl(e.target.value); setBad(false); }} /></label>
            {bad && <p className="err small" role="alert">{t.sheetBadUrl}</p>}
            <button className="primary">{t.sheetSave}</button>
          </form>
          <p className="muted small">🛟 {t.sheetSafe}</p>
        </>
      ) : (
        <>
          <p className="pair-state" role="status">
            <span className={`dot-state${st.at && !st.err ? " on" : ""}`} aria-hidden="true" />
            <span>{st.err ? fmt(t.sheetErr, { err: st.err === "token" ? t.sheetToken : st.err }) : st.at ? fmt(t.sheetOk, { time: timeAgo(st.at, lang) }) : t.sheetWait}</span>
          </p>
          <div className="gen-row">
            <button disabled={st.busy} onClick={ctx.sheet.now}>{t.sheetNow}</button>
            <button className="ghost small" onClick={() => ctx.sure({
              emoji: "📊", title: t.sheetStopSure, body: t.sheetStopBody, yes: t.sheetStop, run: () => ctx.update((x) => ({ ...x, sheet: undefined })),
            })}>{t.sheetStop}</button>
          </div>
          <p className="muted small">🔒 {t.sheetRisk}</p>
        </>
      )}
    </section>
  );
}

const PRESETS = ["🐶", "🐱", "🐰", "🐻", "🦊", "🐼", "🐨", "🐹"];

/** Shrink an uploaded photo to a 128px square, so it fits in the browser's storage. */
async function smallPic(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  c.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
  img.close();
  return c.toDataURL("image/jpeg", 0.8);
}

/** Password form, shared by people and the admin. */
function LoginForm({ ctx, id, canRename }: { ctx: Ctx; id: string; canRename: boolean }) {
  const { s, t } = ctx;
  const acc = (s.accounts ?? []).find((a) => a.id === id);
  const [user, setUser] = useState(acc?.user || (id === "admin" ? "admin" : ""));
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      if (!user.trim()) return setMsg({ ok: false, text: t.needUser });
      if (pass.length < 4) return setMsg({ ok: false, text: t.passShort });
      if (userTaken(s, user, id)) return setMsg({ ok: false, text: t.userTaken });
      setBusy(true);
      const next = await setLogin(s, id, user, pass);
      ctx.update((x) => ({ ...x, accounts: [...(x.accounts ?? []).filter((a) => a.id !== id), next.accounts!.find((a) => a.id === id)!] }));
      setBusy(false); setPass(""); setMsg({ ok: true, text: t.saved });
    }}>
      <div className="row2">
        <label className="field"><span>{t.user}</span>
          <input value={user} maxLength={30} disabled={!canRename} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={(e) => { setUser(e.target.value); setMsg(null); }} /></label>
        <label className="field"><span>{t.newPass}</span>
          <input id={`pass-${id}`} type="password" value={pass} maxLength={100} autoComplete="new-password" onChange={(e) => { setPass(e.target.value); setMsg(null); }} /></label>
      </div>
      <div className="q-actions">
        <button type="submit" disabled={busy}>{t.save}</button>
        {msg && <span className={`small ${msg.ok ? "ok-text" : "err"}`} role="status">{msg.text}</span>}
      </div>
    </form>
  );
}

function AdminPanel({ ctx }: { ctx: Ctx }) {
  const { s, t } = ctx;
  const weak = !hasLogin(s, "admin");
  // Open at first only while the default password is still in use; the prop never changes after that.
  const [startOpen] = useState(weak);
  return (
    <details className={`fold person${weak ? " warn" : ""}`} open={startOpen}>
      <summary>
        <span className="ava" aria-hidden="true">🔑</span>
        <span className="grow"><strong>{t.admin}</strong>
          {weak && <span className="small block warn-text">{t.adminWarn}</span>}</span>
      </summary>
      <div className="fold-body"><LoginForm ctx={ctx} id="admin" canRename /></div>
    </details>
  );
}

function PersonEditor({ ctx, id, admin }: { ctx: Ctx; id: string; admin?: boolean }) {
  const { s, t } = ctx;
  const p = player(s, id);
  const [sure, setSure] = useState(false);
  const [email, setEmailText] = useState(emailOf(s, id) ?? "");
  const setP = (patch: Partial<typeof p>) => ctx.update((x) => ({ ...x, players: x.players.map((y) => (y.id === id ? { ...y, ...patch } : y)) }));
  const logged = hasLogin(s, id);
  const [startOpen] = useState(!admin);
  return (
    <details className="fold person" open={startOpen}>
      <summary>
        <Ava p={p} ink={inkOf(s, id)} />
        <span className="grow">
          <strong>{p.name}</strong>
          <span className={`small block ${logged ? "ok-text" : "muted"}`}>{logged ? `✓ ${t.hasLogin}` : t.noLogin}</span>
        </span>
      </summary>
      <div className="fold-body">
      <label className="field"><span>{t.name}</span>
        <input value={p.name} maxLength={30} onChange={(e) => setP({ name: e.target.value })} /></label>
      <div className="field"><span>{t.avatar}</span>
        <div className="ava-pick" role="radiogroup" aria-label={t.avatar}>
          {PRESETS.map((e) => (
            <button type="button" key={e} role="radio" aria-checked={!p.pic && p.emoji === e} className={!p.pic && p.emoji === e ? "on" : ""}
              onClick={() => setP({ emoji: e, pic: undefined })}>{e}</button>
          ))}
          <label className="file-btn small"><Icon name="upload" size={18} /> {t.upload}
            <input type="file" accept="image/*" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              try { setP({ pic: await smallPic(f) }); } catch { ctx.toast(t.picBad); }
            }} /></label>
          {p.pic && <button type="button" className="ghost small" onClick={() => setP({ pic: undefined })}>{t.clearPic}</button>}
        </div>
      </div>
      <LoginForm ctx={ctx} id={id} canRename={!!admin} />
      <label className="field"><span>{t.email}</span>
        <input type="email" inputMode="email" value={email} maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={(e) => setEmailText(e.target.value)} onBlur={() => ctx.update((x) => setEmail(x, id, email))} />
        <span className="small">{t.emailHint}</span></label>
      {admin && s.players.length > 2 && (
        <button className={`ghost small${sure ? " danger" : ""}`} onBlur={() => setSure(false)}
          onClick={() => (sure ? ctx.update((x) => removePlayer(x, id)) : setSure(true))}>{sure ? t.sure : t.removePerson}</button>
      )}
      </div>
    </details>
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
    <details className="panel fold">
      <summary>{t.data}</summary>
      <div className="fold-body">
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
      </div>
    </details>
  );
}
