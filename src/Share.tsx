// Sending links: a quest to the partner, or the link that connects two phones.
import { useState } from "react";
import type { Ctx } from "./App";
import { fmt } from "./text";
import { pairLink } from "./sync";
import { Icon, timeAgo } from "./ui";

/**
 * Instagram and Messenger have no web address that fills in a message, so the text is copied first and the app is opened.
 * post = may also go on a Facebook wall. Never set it for a link that must stay private.
 */
export function ShareButtons({ ctx, text, subject, link, mail = "", post }: {
  ctx: Ctx; text: string; subject: string; link: string; mail?: string; post?: boolean;
}) {
  const { t } = ctx;
  const [showText, setShowText] = useState(false);
  const canShare = typeof navigator.share === "function";
  const touch = matchMedia("(pointer: coarse)").matches;
  const copy = (what: string, ok: string) => {
    const bad = () => { setShowText(true); ctx.toast(t.copyFail); };
    if (navigator.clipboard) navigator.clipboard.writeText(what).then(() => ctx.toast(ok), bad); else bad();
  };
  const paste = () => copy(text, t.copiedPaste);
  const out = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <>
      <div className="share-actions">
        {canShare && (
          <button className="primary wide" onClick={() => navigator.share({ title: subject, text }).catch(() => {})}>
            <Icon name="parcel" /> {t.shareBtn}
          </button>
        )}
        <a className="btn" href={`https://line.me/R/msg/text/?${encodeURIComponent(text)}`} {...out}>💬 LINE</a>
        <a className="btn" onClick={paste} {...(touch ? { href: `fb-messenger://share/?link=${encodeURIComponent(link)}` } : { href: "https://www.facebook.com/messages/", ...out })}>⚡ Messenger</a>
        <a className="btn" onClick={paste} href="https://www.instagram.com/direct/inbox/" {...out}>📷 Instagram</a>
        {post && <a className="btn" onClick={paste} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} {...out}>👍 Facebook</a>}
        <a className="btn" href={`mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}><Icon name="letter" /> {t.sendEmail}</a>
        <button onClick={() => copy(link, t.linkCopied)}><Icon name="copy" /> {t.copyLink}</button>
      </div>
      {showText && <textarea readOnly rows={3} value={text} aria-label={t.copyLink} onFocus={(e) => e.currentTarget.select()} />}
    </>
  );
}

/** Connect two phones so each one sees what the other taps. */
export function PairPanel({ ctx }: { ctx: Ctx }) {
  const { t, lang, pair } = ctx;
  const [sharing, setSharing] = useState(false);
  if (!pair.key) {
    return (
      <div className="pair">
        <p className="muted small">{t.pairHint}</p>
        <button className="primary wide" onClick={() => { pair.make(); setSharing(true); }}>🔗 {t.pairMake}</button>
      </div>
    );
  }
  const link = pairLink(pair.key), seen = pair.status.partnerAt;
  return (
    <div className="pair">
      <p className="pair-state" role="status">
        <span className={`dot-state${pair.status.online ? " on" : ""}`} aria-hidden="true" />
        <span>{pair.status.online ? t.pairOn : t.pairOff}<br />
          <span className="muted small">{seen ? fmt(t.pairSeen, { time: timeAgo(seen, lang) }) : t.pairNone}</span></span>
      </p>
      {sharing || !seen ? (
        <>
          <p><b>{t.pairSend}</b></p>
          <ShareButtons ctx={ctx} text={fmt(t.pairMsg, { link })} subject={t.pairTitle} link={link} />
          <p className="muted small">🔒 {t.pairRisk}</p>
        </>
      ) : <button className="small" onClick={() => setSharing(true)}>{t.pairAgain}</button>}
      <button className="ghost small" onClick={() => ctx.sure({ emoji: "🔌", title: t.pairStopSure, body: t.pairStopBody, yes: t.pairStop, run: pair.stop })}>{t.pairStop}</button>
    </div>
  );
}
