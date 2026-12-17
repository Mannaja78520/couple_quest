import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LANGS, TEXT, fmt, type Lang, type Text } from "./text";
import {
  fetchConfig, fromConfig, hasLogin, load, logIn, player, questFromLink, receiveQuest, save, unseenQuests,
  type FeedItem, type Session, type State,
} from "./store";
import { CardsView } from "./Cards";
import { QuestsView } from "./Quests";
import { HeartsView } from "./Hearts";
import { SettingsView } from "./Settings";
import { Ava, Icon, inkOf, timeAgo, type IconName } from "./ui";
import { qaState, QA_MODES, type QaMode } from "./qa/worst";

export type Tab = "quests" | "cards" | "hearts" | "settings";
export type Ctx = {
  s: State; t: Text; lang: Lang; session: Session;
  update: (f: (s: State) => State) => void;
  toast: (msg: string) => void;
  replace: (s: State) => void;
  go: (tab: Tab) => void;
};

const TABS: { id: Tab; icon: IconName; key: keyof Text }[] = [
  { id: "quests", icon: "parcel", key: "tabQuests" },
  { id: "cards", icon: "cards", key: "tabCards" },
  { id: "hearts", icon: "heart", key: "tabHearts" },
  { id: "settings", icon: "settings", key: "tabSettings" },
];

const SESSION_KEY = "cq-session";

function savedLang(): Lang {
  try {
    const v = localStorage.getItem("lang");
    if (v && v in LANGS) return v as Lang;
  } catch { /* storage can be blocked; fall back to Thai */ }
  return "th";
}

/** Dev-only test data (?data=worst|empty|demo). Never on the live site, never saved. */
const qa: QaMode | null = (() => {
  if (!import.meta.env.DEV) return null;
  const v = new URLSearchParams(location.search).get("data");
  return v && (QA_MODES as readonly string[]).includes(v) ? (v as QaMode) : null;
})();

function savedSession(s: State | null): Session | null {
  if (!s) return null;
  try {
    const v = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    if (v && typeof v.id === "string" && (v.id === "admin" || s.players.some((p) => p.id === v.id))) return v;
  } catch { /* bad value: log in again */ }
  return null;
}

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [s, setS] = useState<State | null>(() => (qa ? qaState(qa) : load()));
  const [session, setSession] = useState<Session | null>(() => (qa ? { id: "admin", admin: true } : savedSession(s)));
  const [status, setStatus] = useState<"ready" | "loading" | "error">(s ? "ready" : "loading");
  const [saveOk, setSaveOk] = useState(true);
  const [tab, setTab] = useState<Tab>("quests");
  const [help, setHelp] = useState(false);
  const [msg, setMsg] = useState("");
  const timer = useRef<number>(0);
  const linkDone = useRef(false);
  const t = TEXT[lang];

  const start = useCallback(() => {
    setStatus("loading");
    fetchConfig().then((c) => { setS(fromConfig(c)); setStatus("ready"); }).catch(() => setStatus("error"));
  }, []);

  useEffect(() => { if (!s) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s && !qa) setSaveOk(save(s)); }, [s]);
  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("lang", lang); } catch { /* optional */ }
  }, [lang]);
  useEffect(() => {
    if (qa) return;
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* optional */ }
  }, [session]);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(""), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A quest sent by link (#q=...). Read once, after log-in, then the # part is removed.
  useEffect(() => {
    if (!s || !session || linkDone.current) return;
    const m = location.hash.match(/^#q=([\w-]+)$/);
    if (!m) return;
    linkDone.current = true;
    history.replaceState(null, "", location.pathname + location.search);
    const q = questFromLink(m[1], s);
    if (!q) { toast(t.badLink); return; }
    if (s.quests.some((x) => x.id === q.id)) { toast(t.already); return; }
    setS(receiveQuest(s, q));
    setTab("quests");
    toast(fmt(t.gotQuest, { title: q.title }));
  }, [s, session, t, toast]);

  if (!s) {
    return (
      <main className="center">
        {status === "error" ? (
          <div className="panel state" role="alert">
            <p>{t.loadError}</p>
            <button className="primary" onClick={start}><Icon name="refresh" /> {t.retry}</button>
          </div>
        ) : <p className="muted" aria-live="polite">{t.loading}</p>}
      </main>
    );
  }

  const toastEl = <div className={`toast ${msg ? "show" : ""}`} role="status" aria-live="polite">{msg}</div>;

  if (!session) {
    return (
      <>
        <Login s={s} t={t} lang={lang} setLang={setLang} onIn={(x) => {
          setSession(x);
          if (!x.admin) setS((cur) => (cur ? { ...cur, me: x.id } : cur));
          setTab("quests");
        }} />
        {toastEl}
      </>
    );
  }

  // A player always acts as themself. The admin picks who to act as.
  const view: State = session.admin || s.me === session.id ? s : { ...s, me: session.id };
  const ctx: Ctx = {
    s: view, t, lang, toast, session,
    update: (f) => setS((cur) => (cur ? f(session.admin ? cur : { ...cur, me: session.id }) : cur)),
    replace: (next) => setS(next),
    go: (x) => { setTab(x); window.scrollTo({ top: 0 }); },
  };
  const me = player(view, view.me);
  const unseen = unseenQuests(view, view.me).length;
  const weakAdmin = session.admin && !hasLogin(s, "admin");

  return (
    <>
      <header className="top">
        <div className="top-row">
          <div className="brand"><span className="stamp-logo" aria-hidden="true">💌</span><span className="sr">{t.title}</span></div>
          <div className="top-actions">
            {session.admin ? (
              <select aria-label={t.iAm} value={view.me} onChange={(e) => { const id = e.target.value; setS((c) => (c ? { ...c, me: id } : c)); }}>
                {view.players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
              </select>
            ) : (
              <span className="me-chip"><Ava p={me} ink={inkOf(view, me.id)} size="sm" /><span className="name">{me.name}</span></span>
            )}
            <select aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
            <button aria-expanded={help} aria-label={help ? t.close : t.help} onClick={() => setHelp(!help)}>
              <Icon name={help ? "close" : "help"} />
            </button>
            <button className="ghost" onClick={() => { setSession(null); setHelp(false); }}>{t.logout}</button>
          </div>
        </div>
        <div className="airmail" aria-hidden="true" />
      </header>

      <main>
        {help && <div className="panel help pop">{t.helpBody.split("\n").map((l) => <p key={l}>{l}</p>)}</div>}
        {!saveOk && <p className="panel warn" role="alert">{t.saveError}</p>}
        {weakAdmin && tab !== "settings" && (
          <div className="panel warn news-warn" role="status">
            <p>{t.adminWarn}</p>
            <button className="small" onClick={() => { ctx.go("settings"); setTimeout(() => document.getElementById("pass-admin")?.focus(), 0); }}>{t.changeNow}</button>
          </div>
        )}
        <div key={tab} className="view">
          {tab === "quests" && <QuestsView ctx={ctx} />}
          {tab === "cards" && <CardsView ctx={ctx} />}
          {tab === "hearts" && <HeartsView ctx={ctx} />}
          {tab === "settings" && <SettingsView ctx={ctx} />}
        </div>
      </main>

      <nav className="tabs" aria-label="Menu">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? "on" : ""} aria-current={tab === x.id ? "page" : undefined}
            onClick={() => ctx.go(x.id)}>
            <Icon name={x.icon} size={22} />
            <span>{t[x.key] as string}</span>
            {x.id === "quests" && unseen > 0 && <span className="badge" aria-label={fmt(unseen === 1 ? t.newCountOne : t.newCount, { n: unseen })}>{unseen}</span>}
          </button>
        ))}
      </nav>
      {qa && <QaBar mode={qa} />}
      {toastEl}
    </>
  );
}

function Login({ s, t, lang, setLang, onIn }: {
  s: State; t: Text; lang: Lang; setLang: (l: Lang) => void; onIn: (x: Session) => void;
}) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const x = await logIn(s, user, pass).catch(() => null);
    setBusy(false);
    if (x) { onIn(x); return; }
    setBad(true);
    // Restart the shake: drop the class, force a reflow, add it back.
    const el = form.current;
    if (el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
  }

  return (
    <main className="center">
      <form ref={form} className="login" onSubmit={submit} onAnimationEnd={() => form.current?.classList.remove("shake")}>
        <div className="panel postcard form">
          <div className="who-row" aria-hidden="true">
            {s.players.slice(0, 4).map((p) => <Ava key={p.id} p={p} ink={inkOf(s, p.id)} size="lg" />)}
          </div>
          <h1><span aria-hidden="true">💌</span> {t.title}</h1>
          <p className="muted">{t.subtitle}</p>
          <label className="field">{t.user}
            <input value={user} onChange={(e) => { setUser(e.target.value); setBad(false); }} autoComplete="username"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          </label>
          <label className="field">{t.pass}
            <input type="password" value={pass} onChange={(e) => { setPass(e.target.value); setBad(false); }}
              autoComplete="current-password" required />
          </label>
          {bad && <p className="err" role="alert">{t.loginBad}</p>}
          <button className="primary big wide" disabled={busy}>{t.loginBtn}</button>
          <p className="hint">{t.loginHint}</p>
          <p className="note-lock">{t.lockNote}</p>
        </div>
        <select aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
      </form>
    </main>
  );
}

function QaBar({ mode }: { mode: QaMode }) {
  return (
    <nav className="qa-bar" aria-label="Test data (dev only)">
      {QA_MODES.map((m) => <a key={m} href={`?data=${m}`} className={m === mode ? "on" : ""}>{m}</a>)}
    </nav>
  );
}

export function feedText(t: Text, s: State, f: FeedItem) {
  const by = f.by ? player(s, f.by).name : "";
  const [kind, a = "", b = "", c = ""] = f.text.split("|");
  switch (kind) {
    case "start": return t.fStart;
    case "stamp": return fmt(t.fStamp, { by, card: a, n: b, reason: c });
    case "redeem": return fmt(t.fRedeem, { by, card: a, reward: b });
    case "quest-new": return fmt(t.fQuestNew, { by, title: a });
    case "quest-sent": return fmt(t.fQuestSent, { by, title: a });
    case "quest-done": return fmt(t.fQuestDone, { title: a });
    case "heart": return fmt(t.fHeart, { by, text: a });
    case "coupon": return fmt(t.fCoupon, { by, text: a });
    default: return f.text;
  }
}

export function Feed({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const [n, setN] = useState(12);
  if (s.feed.length === 0) return <p className="panel state muted">{t.feedEmpty}</p>;
  return (
    <ol className="feed">
      {s.feed.slice(0, n).map((f) => (
        <li key={f.id} className="feed-item">
          <span className="fe" aria-hidden="true">{f.emoji}</span>
          <div>
            <p>{feedText(t, s, f)}</p>
            <time className="muted small">{timeAgo(f.at, lang)}</time>
          </div>
        </li>
      ))}
      {s.feed.length > n && <li><button className="ghost wide" onClick={() => setN(n + 20)}>{t.more}</button></li>}
    </ol>
  );
}
