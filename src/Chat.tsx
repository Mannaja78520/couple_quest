import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Ctx } from "./App";
import { Ava, Icon, inkOf, timeAgo } from "./ui";
import { fmt } from "./text";
import {
  MSG_MAX, REACTIONS, STICKERS, chatOf, clearChat, msgText, player, reactMsg, seeChat, sendMsg, unreadChat, unsendMsg, type Msg,
} from "./store";

const GAP = 10 * 60_000; // show the time again after 10 quiet minutes
/** Up to 3 emoji and nothing else: shown big, like a sticker. */
const bigEmoji = (t: string) => {
  const x = t.replace(/\s/g, "");
  const n = [...x].filter((c) => /\p{Extended_Pictographic}/u.test(c)).length;
  return n >= 1 && n <= 3 && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f)+$/u.test(x);
};

export function ChatView({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const chat = chatOf(s);
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string | null>(null);   // message whose actions are shown
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [stickers, setStickers] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const lastTap = useRef({ id: "", at: 0 });
  const stick = useRef(true); // keep the newest message in view while it is in view
  const other = s.players.find((p) => p.id !== s.me) ?? player(s, s.me);
  const theirSeen = s.chatSeen?.[other.id] ?? 0;
  const unread = unreadChat(s, s.me).length;

  // Looking at the chat = seen.
  useEffect(() => {
    if (!unread) return;
    const see = () => { if (!document.hidden) ctx.update((x) => seeChat(x, x.me)); };
    see();
    document.addEventListener("visibilitychange", see);
    return () => document.removeEventListener("visibilitychange", see);
  }, [unread]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const on = () => { stick.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120; };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useLayoutEffect(() => {
    if (stick.current) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [chat.length, stickers, replyTo]);

  // Grow the box with the text, up to 5 lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 132)}px`;
  }, [text]);

  const send = (sticker?: string) => {
    if (!sticker && !text.trim()) return;
    stick.current = true;
    ctx.update((x) => sendMsg(x, text, sticker, replyTo?.id));
    if (!sticker) setText("");
    setReplyTo(null);
    setOpen(null);
  };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter makes a new line. Not while an IME (Thai/Chinese/Japanese) is still choosing.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
  };
  const tap = (m: Msg) => {
    const now = Date.now(), twice = lastTap.current.id === m.id && now - lastTap.current.at < 320;
    lastTap.current = { id: m.id, at: twice ? 0 : now };
    if (twice) { // double tap = ❤️, like Instagram
      if (m.re?.[s.me] !== "❤️") ctx.update((x) => reactMsg(x, m.id, "❤️"));
      setOpen(null);
    } else setOpen(open === m.id ? null : m.id);
  };
  const copy = (m: Msg) => {
    navigator.clipboard?.writeText(msgText(m)).then(() => ctx.toast(t.chatCopied), () => ctx.toast(t.chatCopyBad));
    setOpen(null);
  };
  const clearAll = () => ctx.sure({
    emoji: "🗑️", title: t.chatClearSure, body: t.chatClearBody, yes: t.chatClear,
    run: () => { ctx.update(clearChat); setOpen(null); setReplyTo(null); ctx.toast(t.chatCleared); },
  });

  const byId = new Map(chat.map((m) => [m.id, m]));
  const lastMine = [...chat].reverse().find((m) => m.from === s.me);

  return (
    <section className="chat" aria-label={t.tabChat}>
      <div className="chat-head">
        <Ava p={other} ink={inkOf(s, other.id)} />
        <h2 className="grow">{other.name}</h2>
        {chat.length > 0 && (
          <button className="ghost small danger-text" onClick={clearAll}><Icon name="trash" size={18} /> {t.chatClear}</button>
        )}
      </div>

      {chat.length === 0 ? (
        <div className="panel state muted chat-empty">
          <p className="chat-empty-emoji" aria-hidden="true">💬</p>
          <p>{fmt(t.chatEmpty, { name: other.name })}</p>
          <p className="small">{t.chatTip}</p>
        </div>
      ) : (
        <ol className="msgs">
          {chat.map((m, i) => {
            const mine = m.from === s.me, prev = chat[i - 1], next = chat[i + 1];
            const showTime = !prev || m.at - prev.at > GAP;
            const tail = !next || next.from !== m.from || next.at - m.at > GAP;
            const quoted = m.reply ? byId.get(m.reply) : undefined;
            const big = !!m.sticker || bigEmoji(m.text);
            const re = Object.entries(m.re ?? {});
            return (
              <li key={m.id} className={`msg ${mine ? "mine" : "theirs"} ${tail ? "tail" : ""} ${re.length ? "has-re" : ""}`}>
                {showTime && <time className="msg-time muted small">{timeAgo(m.at, lang)}</time>}
                <div className="msg-row">
                  {!mine && <span className="msg-ava">{tail && <Ava p={player(s, m.from)} ink={inkOf(s, m.from)} size="sm" />}</span>}
                  <div className="msg-col">
                    {m.reply && (
                      <p className="msg-quote small">
                        <Icon name="reply" size={14} /> {quoted ? msgText(quoted) : t.chatGone}
                      </p>
                    )}
                    <button className={`bubble ${big ? "big" : ""} ${m.sticker ? "sticker" : ""} ink-${inkOf(s, m.from)}`}
                      aria-expanded={open === m.id} aria-label={`${player(s, m.from).name}: ${msgText(m)}`} onClick={() => tap(m)}>
                      {msgText(m)}
                    </button>
                    {re.length > 0 && (
                      <span className="re-pill" aria-label={re.map(([who, e]) => `${player(s, who).name} ${e}`).join(", ")}>
                        {re.map(([who, e]) => <span key={who} aria-hidden="true">{e}</span>)}
                      </span>
                    )}
                  </div>
                </div>
                {open === m.id && (
                  <div className="msg-menu pop" role="group" aria-label={t.chatActions}>
                    <div className="re-row">
                      {REACTIONS.map((e) => (
                        <button key={e} className={m.re?.[s.me] === e ? "on" : ""} aria-pressed={m.re?.[s.me] === e}
                          aria-label={fmt(t.chatReactWith, { e })}
                          onClick={() => { ctx.update((x) => reactMsg(x, m.id, e)); setOpen(null); }}>{e}</button>
                      ))}
                    </div>
                    <div className="msg-acts">
                      <button className="small" onClick={() => { setReplyTo(m); setOpen(null); box.current?.focus(); }}>
                        <Icon name="reply" size={16} /> {t.chatReply}
                      </button>
                      {!m.sticker && <button className="small" onClick={() => copy(m)}><Icon name="copy" size={16} /> {t.chatCopy}</button>}
                      {mine && (
                        <button className="small danger" onClick={() => { ctx.update((x) => unsendMsg(x, m.id)); setOpen(null); }}>
                          <Icon name="trash" size={16} /> {t.chatUnsend}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {m === lastMine && theirSeen >= m.at && <p className="msg-seen muted small">{t.chatSeen}</p>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="composer">
        {stickers && (
          <div className="sticker-tray pop" role="group" aria-label={t.chatStickers}>
            {Object.entries(STICKERS).map(([id, e]) => (
              <button key={id} aria-label={e} onClick={() => send(id)}>{e}</button>
            ))}
          </div>
        )}
        {replyTo && (
          <div className="reply-bar small">
            <Icon name="reply" size={16} />
            <span className="grow">
              <strong>{fmt(t.chatReplyTo, { name: player(s, replyTo.from).name })}</strong> {msgText(replyTo)}
            </span>
            <button className="ghost" aria-label={t.cancel} onClick={() => setReplyTo(null)}><Icon name="close" size={18} /></button>
          </div>
        )}
        <div className="compose-row">
          <button className={`ghost ${stickers ? "on" : ""}`} aria-expanded={stickers} aria-label={t.chatStickers}
            onClick={() => setStickers(!stickers)}><Icon name="smile" size={24} /></button>
          <label className="grow">
            <span className="sr">{t.chatPh}</span>
            <textarea ref={box} rows={1} value={text} placeholder={t.chatPh} maxLength={MSG_MAX} enterKeyHint="send"
              onChange={(e) => setText(e.target.value)} onKeyDown={key} onFocus={() => setStickers(false)} />
          </label>
          <button className="primary send" aria-label={t.chatSend} disabled={!text.trim()} onClick={() => send()}>
            <Icon name="send" size={20} />
          </button>
        </div>
      </div>
    </section>
  );
}
