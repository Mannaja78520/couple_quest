import { useEffect, useState } from "react";
import { LANGS, TEXT, type Lang } from "./text";

function savedLang(): Lang {
  try {
    const v = localStorage.getItem("lang");
    if (v && v in LANGS) return v as Lang;
  } catch { /* storage can be blocked; fall back to Thai */ }
  return "th";
}

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [help, setHelp] = useState(false);
  const t = TEXT[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem("lang", lang); } catch { /* optional */ }
  }, [lang]);

  return (
    <main>
      <nav>
        <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
        <button aria-expanded={help} onClick={() => setHelp(!help)}>{help ? t.close : t.help}</button>
      </nav>
      {help && <p className="help">{t.helpBody}</p>}
      <header>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </header>
      <section>
        {[t.compatibility, t.rewards].map((name) => (
          <article key={name}>
            <h2>{name}</h2>
            <p>{t.soon}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
