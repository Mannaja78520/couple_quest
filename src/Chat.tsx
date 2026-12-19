import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Ctx } from "./App";
import { Ava, Icon, clock, dayLabel, inkOf, sameDay, timeAgo } from "./ui";
import { fmt } from "./text";
import {
  MSG_MAX, REACTIONS, STICKERS, chatFor, clearChat, hideMsg, msgText, player, reactMsg, seeChat, sendMsg, unreadChat, unsendMsg, type Msg,
} from "./store";

const GAP = 10 * 60_000;   // messages closer than this sit together as one group
const BREAK = 60 * 60_000; // after an hour of quiet, a time label like Instagram's
const SWIPE = 72;          // how far the list slides left to show every message's time
/** Up to 3 emoji and nothing else: shown big, like a sticker. */
const bigEmoji = (t: string) => {
  const x = t.replace(/\s/g, "");
  const n = [...x].filter((c) => /\p{Extended_Pictographic}/u.test(c)).length;
  return n >= 1 && n <= 3 && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f)+$/u.test(x);
};

/** More emoji for the "+" list. Any other emoji can be typed from the phone's own emoji keyboard. */
const MORE = [
  "🥰", "😍", "😘", "🥺", "🤣", "😭", "😆", "😅", "😳", "🤔", "🙄", "😴", "🤗", "😎", "🤤", "🥹",
  "🔥", "✨", "💯", "🎉", "👏", "🙏", "👌", "💪", "💕", "💖", "💔", "🫶", "🌹", "🍰", "🍜", "☕",
];
/** The first emoji in what was typed (a whole one, with skin tone or joined parts), or "". */
function firstEmoji(text: string): string {
  const one = /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*/u;
  return text.match(one)?.[0] ?? "";
}

export function ChatView({ ctx }: { ctx: Ctx }) {
  const { s, t, lang } = ctx;
  const chat = chatFor(s, s.me);
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string | null>(null);   // message whose actions are shown
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [stickers, setStickers] = useState(false);
  const [more, setMore] = useState(false); // the "+" emoji list under the open message
  const box = useRef<HTMLTextAreaElement>(null);
  const lastTap = useRef({ id: "", at: 0 });
  const list = useRef<HTMLDivElement>(null); // the scrolling message list; newest at the bottom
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

  // The page itself does not scroll on the chat tab: only the message list does, and it starts at the newest message.
  useEffect(() => {
    document.documentElement.classList.add("chat-mode");
    return () => document.documentElement.classList.remove("chat-mode");
  }, []);
  const toBottom = () => { const el = list.current; if (el) el.scrollTop = 0; }; // column-reverse: 0 = the bottom

  // Grow the box with the text, up to 5 lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 132)}px`;
  }, [text]);

  const send = (sticker?: string) => {
    if (!sticker && !text.trim()) return;
    toBottom();
    ctx.update((x) => sendMsg(x, text, sticker, replyTo?.id));
    if (!sticker) setText("");
    setReplyTo(null);
    setOpen(null);
  };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter makes a new line. Not while an IME (Thai/Chinese/Japanese) is still choosing.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
  };
  // Slide the list left (finger or mouse) to see the time of every message, like Instagram. Up and down still scrolls.
  const msgs = useRef<HTMLOListElement>(null);
  const drag = useRef({ x: 0, y: 0, on: false, side: false, moved: false });
  const slide = (dx: number, ease = false) => {
    const el = msgs.current;
    if (!el) return;
    el.style.transition = ease ? "transform 220ms var(--ease-out)" : "none";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
  };
  const swipe = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { drag.current = { x: e.clientX, y: e.clientY, on: true, side: false, moved: false }; },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d.on) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.side) {
        if (Math.abs(dy) > 10) { d.on = false; return; }        // a scroll, not a slide
        if (Math.abs(dx) < 10 || dx > 0) return;
        d.side = true;
      }
      d.moved = true;
      slide(Math.max(-SWIPE, Math.min(0, dx)));
    },
    onPointerUp: () => { if (drag.current.side) slide(0, true); drag.current.on = false; },
    onPointerCancel: () => { slide(0, true); drag.current.on = false; },
  };
  const tap = (m: Msg) => {
    if (drag.current.moved) { drag.current.moved = false; return; } // the end of a slide is not a tap
    const now = Date.now(), twice = lastTap.current.id === m.id && now - lastTap.current.at < 320;
    lastTap.current = { id: m.id, at: twice ? 0 : now };
    if (twice) { // double tap = ❤️, like Instagram
      if (m.re?.[s.me] !== "❤️") ctx.update((x) => reactMsg(x, m.id, "❤️"));
      setOpen(null);
    } else { setOpen(open === m.id ? null : m.id); setMore(false); }
  };
  const react = (m: Msg, e: string) => { ctx.update((x) => reactMsg(x, m.id, e)); setOpen(null); setMore(false); };
  const copy = (m: Msg) => {
    navigator.clipboard?.writeText(msgText(m)).then(() => ctx.toast(t.chatCopied), () => ctx.toast(t.chatCopyBad));
    setOpen(null);
  };
  const clearAll = () => ctx.sure({
    emoji: "🗑️", title: t.chatClearSure, body: fmt(t.chatClearBody, { name: other.name }), yes: t.chatClear,
    run: () => { ctx.update(clearChat); setOpen(null); setReplyTo(null); ctx.toast(t.chatCleared); },
  });

  const byId = new Map(chat.map((m) => [m.id, m])); // a reply to a message I deleted shows "deleted"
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

      <div className="msgs-scroll" ref={list} {...swipe}>
      {chat.length === 0 ? (
        <div className="panel state muted chat-empty">
          <p className="chat-empty-emoji" aria-hidden="true">💬</p>
          <p>{fmt(t.chatEmpty, { name: other.name })}</p>
          <p className="small">{t.chatTip}</p>
        </div>
      ) : (
        <ol className="msgs" ref={msgs}>
          {chat.map((m, i) => {
            const mine = m.from === s.me, prev = chat[i - 1], next = chat[i + 1];
            const newDay = !prev || !sameDay(prev.at, m.at);
            const gap = newDay || m.at - prev.at > BREAK;
            const tail = !next || next.from !== m.from || next.at - m.at > GAP || !sameDay(next.at, m.at);
            const seen = m === lastMine && theirSeen >= m.at;
            const quoted = m.reply ? byId.get(m.reply) : undefined;
            const big = !!m.sticker || bigEmoji(m.text);
            const re = Object.entries(m.re ?? {});
            return (
              <Fragment key={m.id}>
              {gap && <li className={`day-sep${newDay ? " sticky" : ""}`}><span>{dayLabel(m.at, lang, t.chatToday, t.chatYesterday)} {clock(m.at, lang)}</span></li>}
              <li className={`msg ${mine ? "mine" : "theirs"} ${tail ? "tail" : ""} ${re.length ? "has-re" : ""}`}>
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
                      {[...REACTIONS, ...(m.re?.[s.me] && !REACTIONS.includes(m.re[s.me]) ? [m.re[s.me]] : [])].map((e) => (
                        <button key={e} className={m.re?.[s.me] === e ? "on" : ""} aria-pressed={m.re?.[s.me] === e}
                          aria-label={fmt(t.chatReactWith, { e })} onClick={() => react(m, e)}>{e}</button>
                      ))}
                      <button className={`re-plus ${more ? "on" : ""}`} aria-expanded={more} aria-label={t.chatMoreEmoji}
                        onClick={() => setMore(!more)}><Icon name="plus" size={20} /></button>
                    </div>
                    {more && (
                      <div className="re-more pop">
                        <label className="field">
                          <span className="small">{t.chatEmojiKb}</span>
                          <input autoFocus placeholder="😀" enterKeyHint="done" autoComplete="off"
                            onChange={(e) => { const x = firstEmoji(e.target.value); if (x) react(m, x); else e.target.value = ""; }} />
                        </label>
                        <div className="re-grid">
                          {MORE.map((e) => (
                            <button key={e} className={m.re?.[s.me] === e ? "on" : ""} aria-label={fmt(t.chatReactWith, { e })}
                              onClick={() => react(m, e)}>{e}</button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="msg-acts">
                      <button className="small" onClick={() => { setReplyTo(m); setOpen(null); box.current?.focus(); }}>
                        <Icon name="reply" size={16} /> {t.chatReply}
                      </button>
                      {!m.sticker && <button className="small" onClick={() => copy(m)}><Icon name="copy" size={16} /> {t.chatCopy}</button>}
                      <button className="small" onClick={() => { ctx.update((x) => hideMsg(x, m.id)); setOpen(null); }}>
                        <Icon name="trash" size={16} /> {t.chatHide}
                      </button>
                      {mine && (
                        <button className="small danger" onClick={() => { ctx.update((x) => unsendMsg(x, m.id)); setOpen(null); }}>
                          <Icon name="undo" size={16} /> {t.chatUnsend}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <time className="msg-at muted" dateTime={new Date(m.at).toISOString()} title={timeAgo(m.at, lang)}>{clock(m.at, lang)}</time>
                {(seen || open === m.id) && (
                  <p className="msg-clock muted">{open === m.id ? `${clock(m.at, lang)}${seen ? ` · ${t.chatSeen}` : ""}` : t.chatSeen}</p>
                )}
              </li>
              </Fragment>
            );
          })}
        </ol>
      )}
      </div>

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
