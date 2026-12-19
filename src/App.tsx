import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LANGS, TEXT, fmt, type Lang, type Text } from "./text";
import {
  ackNews, asksFor, fetchConfig, unreadChat, fromConfig, hasLogin, load, logIn, news, player, questFromLink, receiveQuest, save, unseenQuests,
  type FeedItem, type Session, type State,
} from "./store";
import { CardsView } from "./Cards";
import { QuestsView } from "./Quests";
import { HeartsView } from "./Hearts";
import { ChatView } from "./Chat";
import { SettingsView } from "./Settings";
import { AskSheet, GainSheet, PopView, SheetHost, SureSheet, type Pop, type Sure } from "./Sheets";
import { useNotices, usePair, type Pair } from "./live";
import { stamp } from "./merge";
import { pairKeyFrom } from "./sync";
import { useSheet, type SheetStatus } from "./sheet";
import { confetti } from "./fx";
import { Ava, Icon, inkOf, timeAgo, type IconName } from "./ui";
import { qaState, QA_MODES, type QaMode } from "./qa/worst";

export type Tab = "quests" | "cards" | "hearts" | "chat" | "settings";
export type Ctx = {
  s: State; t: Text; lang: Lang; session: Session;
  update: (f: (s: State) => State) => void;
  toast: (msg: string) => void;
  replace: (s: State) => void;
  go: (tab: Tab) => void;
  setLang: (l: Lang) => void;
  logout: () => void;
  /** Ask "are you sure?" first, then run. */
  sure: (x: Sure) => void;
  /** The short bouncing card after a request or a "yes". */
  pop: (x: Pop) => void;
  /** Open the confirm pop-up of one request. */
  openAsk: (id: string) => void;
  pair: Pair;
  sheet: { status: SheetStatus; now: () => void };
};

const TABS: { id: Tab; icon: IconName; key: keyof Text }[] = [
  { id: "quests", icon: "parcel", key: "tabQuests" },
  { id: "cards", icon: "cards", key: "tabCards" },
  { id: "hearts", icon: "heart", key: "tabHearts" },
  { id: "chat", icon: "chat", key: "tabChat" },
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

/** True while someone writes in a field, so no pop-up takes the keyboard away. */
function useTyping() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let wait = 0;
    const field = (e: EventTarget | null) => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !["radio", "checkbox", "button", "file", "color"].includes(e.type));
    const go = (e: FocusEvent) => { if (field(e.target)) { clearTimeout(wait); setOn(true); } };
    const end = (e: FocusEvent) => { if (field(e.target)) { clearTimeout(wait); wait = window.setTimeout(() => setOn(false), 600); } };
    document.addEventListener("focusin", go);
    document.addEventListener("focusout", end);
    return () => { clearTimeout(wait); document.removeEventListener("focusin", go); document.removeEventListener("focusout", end); };
  }, []);
  return on;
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
  const [sure, setSure] = useState<(Sure & { id: number }) | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [later, setLater] = useState<ReadonlySet<string>>(() => new Set());
  const [pop, setPop] = useState<(Pop & { id: number }) | null>(null);
  const popTimer = useRef<number>(0);
  const count = useRef(0);
  const typing = useTyping();
  const pair = usePair(s, setS, !!qa);
  const gsheet = useSheet(s, setS, !!qa);
  const meId = session ? (session.admin ? s?.me ?? null : session.id) : null;
  useNotices(qa ? null : s, meId, t);

  const ask = useCallback((x: Sure) => setSure({ ...x, id: ++count.current }), []);
  const showPop = useCallback((x: Pop) => {
    setPop({ ...x, id: ++count.current });
    if (x.big) confetti(60);
    clearTimeout(popTimer.current);
    popTimer.current = window.setTimeout(() => setPop(null), x.big ? 1700 : 1300);
  }, []);
  useEffect(() => () => clearTimeout(popTimer.current), []);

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
    setS((cur) => (cur ? stamp(cur, receiveQuest({ ...cur, me: s.me }, q)) : cur));
    setTab("quests");
    toast(fmt(t.gotQuest, { title: q.title }));
  }, [s, session, t, toast]);

  // The link that connects two phones (#pair=...). Works before log-in, because the log-in names come from the other phone.
  const ready = !!s;
  useEffect(() => {
    if (!ready || qa) return;
    const read = () => {
      const key = pairKeyFrom(location.hash);
      if (!key) return;
      history.replaceState(null, "", location.pathname + location.search);
      if (key === pair.key) { toast(t.pairSame); return; }
      ask({ emoji: "🔗", title: t.pairJoin, body: t.pairJoinBody, yes: t.pairYes, run: () => { pair.join(key); showPop({ emoji: "🔗", text: t.pairJoined }); } });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [ready, pair.key, pair.join, t, ask, toast, showPop]);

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
        <SheetHost show={sure ? `s${sure.id}` : null} onClose={() => setSure(null)}>
          {sure && <SureSheet key={sure.id} ctx={{ t }} x={sure} onClose={() => setSure(null)} />}
        </SheetHost>
        <PopView x={pop} />
        {toastEl}
      </>
    );
  }

  // A player always acts as themself. The admin picks who to act as.
  const view: State = session.admin || s.me === session.id ? s : { ...s, me: session.id };
  const ctx: Ctx = {
    s: view, t, lang, toast, session,
    update: (f) => setS((cur) => (cur ? stamp(cur, f(session.admin ? cur : { ...cur, me: session.id })) : cur)),
    // All data changed at once: leave the pair first, or the other phone's data would mix back in.
    replace: (next) => { pair.stop(); setS(next); },
    sure: ask, pop: showPop, openAsk: setAsking, pair, sheet: { status: gsheet.status, now: () => void gsheet.now() },
    go: (x) => { setTab(x); window.scrollTo({ top: 0 }); },
    setLang,
    logout: () => { setSession(null); setHelp(false); setSure(null); setAsking(null); setLater(new Set()); },
  };
  const me = player(view, view.me);
  const unseen = unseenQuests(view, view.me).length;
  const asks = asksFor(view, view.me), todo = unseen + asks.length;
  const unreadMsgs = tab === "chat" ? 0 : unreadChat(view, view.me).length;

  // One pop-up at a time: "are you sure?", then what they opened, then news, then requests that wait for an answer.
  const opened = asks.find((a) => a.id === asking);
  const quiet = typing || !!pop;
  const fresh = news(view, view.me), hasNews = fresh.answers.length + fresh.hearts.length > 0;
  const next = opened ?? (quiet || hasNews ? undefined : asks.find((a) => !later.has(a.id)));
  const gains = !opened && !quiet && hasNews;
  const sheet = sure ? `s${sure.id}` : next ? `a${next.id}` : gains ? "gain" : null;
  const putOff = (id: string) => { setAsking(null); setLater((x) => new Set(x).add(id)); };
  const closeSheet = () => {
    if (sure) setSure(null);
    else if (next) putOff(next.id);
    else if (gains) ctx.update((x) => ackNews(x, x.me));
  };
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
            <button aria-expanded={help} aria-label={help ? t.close : t.help} onClick={() => setHelp(!help)}>
              <Icon name={help ? "close" : "help"} />
            </button>
          </div>
        </div>
        <div className="airmail" aria-hidden="true" />
      </header>

      <main className={tab === "chat" ? "chat-on" : undefined}>
        {help && <div className="panel help pop">{t.helpBody.split("\n").map((l) => <p key={l}>{l}</p>)}</div>}
        {!saveOk && <p className="panel warn" role="alert">{t.saveError}</p>}
        <div key={tab} className="view">
          {tab === "quests" && <QuestsView ctx={ctx} />}
          {tab === "cards" && <CardsView ctx={ctx} />}
          {tab === "hearts" && <HeartsView ctx={ctx} />}
          {tab === "chat" && <ChatView ctx={ctx} />}
          {tab === "settings" && <SettingsView ctx={ctx} />}
        </div>
      </main>

      <nav className="tabs" aria-label="Menu">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? "on" : ""} aria-current={tab === x.id ? "page" : undefined}
            onClick={() => ctx.go(x.id)}>
            <Icon name={x.icon} size={22} />
            <span>{t[x.key] as string}</span>
            {x.id === "quests" && todo > 0 && <span className="badge" aria-label={fmt(t.todoCount, { n: todo })}>{todo}</span>}
            {x.id === "chat" && unreadMsgs > 0 && <span className="badge" aria-label={fmt(t.chatUnread, { n: unreadMsgs })}>{unreadMsgs > 99 ? "99+" : unreadMsgs}</span>}
            {x.id === "settings" && weakAdmin && <span className="badge dot" role="img" aria-label={t.adminWarn} />}
          </button>
        ))}
      </nav>
      {qa && <QaBar mode={qa} />}
      <SheetHost show={sheet} onClose={closeSheet}>
        {sure ? <SureSheet key={sure.id} ctx={ctx} x={sure} onClose={() => setSure(null)} />
          : next ? <AskSheet key={next.id} ctx={ctx} a={next} onLater={() => putOff(next.id)} />
          : gains ? <GainSheet ctx={ctx} /> : null}
      </SheetHost>
      <PopView x={pop} />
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
          <select className="lang-mini" aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          </select>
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
          <p className="muted small center-text">{t.loginHint}</p>
        </div>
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
    case "ask-give": return fmt(t.fAskGive, { by, card: a, n: b });
    case "ask-stamps": return fmt(t.fAskStamps, { by, card: a, n: b });
    case "ask-redeem": return fmt(t.fAskRedeem, { by, reward: b });
    case "ask-coupon": return fmt(t.fAskCoupon, { by, text: a });
    case "ask-no": return fmt(t.fAskNo, { by, text: a });
    case "coupon": return fmt(t.fCoupon, { by, text: a });
    case "unstamp": return fmt(t.fUnstamp, { by, card: a, n: b });
    case "unheart": return fmt(t.fUnheart, { by, n: a });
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
