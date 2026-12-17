import { useCallback, useEffect, useRef, useState } from "react";
import { LANGS, TEXT, fmt, type Lang, type Text } from "./text";
import { fetchConfig, fromConfig, load, player, questToday, save, totalStamps, type State, type FeedItem } from "./store";
import { CardsView, CardMini } from "./Cards";
import { QuestsView, QuestItem } from "./Quests";
import { HeartsView } from "./Hearts";
import { SettingsView } from "./Settings";

export type Ctx = {
  s: State; t: Text; lang: Lang;
  update: (f: (s: State) => State) => void;
  toast: (msg: string) => void;
  replace: (s: State) => void;
};

type Tab = "home" | "cards" | "quests" | "hearts" | "settings";
const TABS: { id: Tab; icon: string; key: keyof Text }[] = [
  { id: "home", icon: "🏠", key: "tabHome" },
  { id: "cards", icon: "🎫", key: "tabCards" },
  { id: "quests", icon: "📜", key: "tabQuests" },
  { id: "hearts", icon: "💗", key: "tabHearts" },
  { id: "settings", icon: "⚙️", key: "tabSettings" },
];

function savedLang(): Lang {
  try {
    const v = localStorage.getItem("lang");
    if (v && v in LANGS) return v as Lang;
  } catch { /* storage can be blocked; fall back to Thai */ }
  return "th";
}

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [s, setS] = useState<State | null>(load);
  const [status, setStatus] = useState<"ready" | "loading" | "error">(s ? "ready" : "loading");
  const [saveOk, setSaveOk] = useState(true);
  const [tab, setTab] = useState<Tab>("home");
  const [help, setHelp] = useState(false);
  const [msg, setMsg] = useState("");
  const timer = useRef<number>(0);
  const t = TEXT[lang];

  const start = useCallback(() => {
    setStatus("loading");
    fetchConfig().then((c) => { setS(fromConfig(c)); setStatus("ready"); }).catch(() => setStatus("error"));
  }, []);

  useEffect(() => { if (!s) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s) setSaveOk(save(s)); }, [s]);
  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("lang", lang); } catch { /* optional */ }
  }, [lang]);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(""), 2600);
  }, []);

  if (!s) {
    return (
      <main className="center">
        <div className="logo-heart" aria-hidden="true">💞</div>
        {status === "error" ? (
          <div className="panel state" role="alert">
            <p>{t.loadError}</p>
            <button className="primary" onClick={start}>{t.retry}</button>
          </div>
        ) : <p className="muted" aria-live="polite">{t.loading}</p>}
      </main>
    );
  }

  const ctx: Ctx = {
    s, t, lang, toast,
    update: (f) => setS((cur) => (cur ? f(cur) : cur)),
    replace: (next) => setS(next),
  };

  return (
    <>
      <div className="bg" aria-hidden="true"><i /><i /><i /></div>
      <header className="top">
        <div className="brand"><span className="beat" aria-hidden="true">💞</span> {t.title}</div>
        <div className="top-actions">
          <div className="who" role="group" aria-label={t.iAm}>
            {s.players.map((p) => (
              <button key={p.id} className={p.id === s.me ? "on" : ""} aria-pressed={p.id === s.me}
                title={p.name} onClick={() => ctx.update((x) => ({ ...x, me: p.id }))}>
                <span aria-hidden="true">{p.emoji}</span><span className="sr">{p.name}</span>
              </button>
            ))}
          </div>
          <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          </select>
          <button aria-expanded={help} onClick={() => setHelp(!help)}>{help ? t.close : t.help}</button>
        </div>
      </header>

      <main>
        {help && <div className="panel help pop">{t.helpBody.split("\n").map((l) => <p key={l}>{l}</p>)}</div>}
        {!saveOk && <p className="panel warn" role="alert">{t.saveError}</p>}
        <div key={tab} className="view">
          {tab === "home" && <Home ctx={ctx} go={setTab} />}
          {tab === "cards" && <CardsView ctx={ctx} />}
          {tab === "quests" && <QuestsView ctx={ctx} />}
          {tab === "hearts" && <HeartsView ctx={ctx} />}
          {tab === "settings" && <SettingsView ctx={ctx} lang={lang} setLang={setLang} />}
        </div>
      </main>

      <nav className="tabs" aria-label="Menu">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? "on" : ""} aria-current={tab === x.id ? "page" : undefined}
            onClick={() => { setTab(x.id); window.scrollTo({ top: 0 }); }}>
            <span className="ti" aria-hidden="true">{x.icon}</span>
            <span>{t[x.key] as string}</span>
          </button>
        ))}
      </nav>
      <div className={`toast ${msg ? "show" : ""}`} role="status" aria-live="polite">{msg}</div>
    </>
  );
}

function Home({ ctx, go }: { ctx: Ctx; go: (t: Tab) => void }) {
  const { s, t } = ctx;
  const me = player(s, s.me);
  const daily = s.quests.filter((q) => q.repeat === "daily" || questToday(q) !== "done");
  return (
    <>
      <section className="hero">
        <div className="pair" aria-hidden="true">
          {s.players.map((p, i) => <span key={p.id} className={`ava a${i}`}>{p.emoji}</span>)}
          <span className="mid-heart">💗</span>
        </div>
        <h1>{fmt(t.hello, { name: me.name })}</h1>
        <p className="muted">{t.subtitle}</p>
      </section>

      <h2 className="sec">{t.todayQuests}</h2>
      {daily.length === 0 ? <p className="panel state muted">{t.questsEmpty}</p> : (
        <div className="list">{daily.slice(0, 5).map((q) => <QuestItem key={q.id} ctx={ctx} q={q} compact />)}</div>
      )}

      <h2 className="sec">{t.myCards}</h2>
      <div className="grid">
        {s.cards.map((c) => (
          <button key={c.id} className="mini-wrap" onClick={() => go("cards")}
            aria-label={`${c.title} ${totalStamps(s, c.id)}`}>
            <CardMini ctx={ctx} card={c} />
          </button>
        ))}
      </div>

      <h2 className="sec">{t.feed}</h2>
      <Feed ctx={ctx} />
    </>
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
    default: return f.text;
  }
}

export function timeAgo(at: number, lang: Lang) {
  const d = new Date(at);
  return d.toLocaleString(lang === "th" ? "th-TH" : lang === "zh" ? "zh-CN" : lang === "ja" ? "ja-JP" : "en-US",
    { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function Feed({ ctx }: { ctx: Ctx }) {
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
      {s.feed.length > n && <li><button className="ghost wide" onClick={() => setN(n + 20)}>…</button></li>}
    </ol>
  );
}
