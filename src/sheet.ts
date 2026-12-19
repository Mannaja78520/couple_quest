// Keeps a full copy of the data in the couple's own Google Sheet, through a small Apps Script web app
// (public/google-sheet-script.gs). The sheet is the copy that stays when a browser is cleared or a phone changes.
// Each phone reads the sheet, puts it together with its own data (merge.ts), and writes the result back.
// The script keeps a version number, so two phones writing at the same time never overwrite each other.
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { looksRight, merge, outgoing, text } from "./merge";
import { exportCode, type SheetLink, type State } from "./store";

export type SheetStatus = { busy: boolean; at: number; err: string };
type Reply = { ok: boolean; ver?: number; data?: string; conflict?: boolean; err?: string };

const POLL_MS = 30000, BACKUP = "couple-quest-before-sheet";
export const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec$/;

export const newSheetLink = (url: string): SheetLink => ({
  url: url.trim(),
  token: Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, "0")).join(""),
});

async function call(link: SheetLink, body: Record<string, unknown>): Promise<Reply> {
  // text/plain keeps the browser from asking the script for permission first, which Apps Script cannot answer.
  const res = await fetch(link.url, {
    method: "POST", redirect: "follow", body: JSON.stringify({ ...body, token: link.token }),
    headers: { "Content-Type": "text/plain;charset=utf-8" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Reply;
}

/** Keep one copy of what this phone had before its first sheet sync. Merging never deletes, but this costs nothing. */
function backupOnce(s: State) {
  try { if (!localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, JSON.stringify({ at: Date.now(), code: exportCode(s) })); } catch { /* full: the sheet still only adds */ }
}

export function useSheet(s: State | null, setS: Dispatch<SetStateAction<State | null>>, off: boolean) {
  const [status, setStatus] = useState<SheetStatus>({ busy: false, at: 0, err: "" });
  const cur = useRef(s);
  cur.current = s;
  const link = off ? undefined : s?.sheet;
  const key = link ? `${link.url} ${link.token}` : "";
  const busy = useRef(false), again = useRef(false), timer = useRef(0);

  const run = useCallback(async () => {
    const l = cur.current?.sheet;
    if (!l || off) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    setStatus((x) => ({ ...x, busy: true }));
    try {
      backupOnce(cur.current!);
      for (let i = 0; i < 4; i++) {
        const got = await call(l, { op: "get" });
        if (!got.ok) throw new Error(got.err ?? "error");
        let mine = cur.current!;
        let theirs: State | null = null;
        try { const x: unknown = got.data ? JSON.parse(got.data) : null; if (looksRight(x)) theirs = x; } catch { /* empty or broken: write ours */ }
        if (theirs) {
          const t = theirs;
          if (merge(mine, t) !== mine) { mine = merge(mine, t); setS((c) => (c ? merge(c, t) : c)); }
        }
        const out = outgoing({ ...mine, sheet: mine.sheet ?? l }, true);
        if (theirs && text(out) === text(theirs)) break;
        const put = await call(l, { op: "put", base: got.ver ?? 0, data: JSON.stringify(out) });
        if (put.ok) break;
        if (!put.conflict) throw new Error(put.err ?? "error");
      }
      setStatus({ busy: false, at: Date.now(), err: "" });
    } catch (e) {
      setStatus((x) => ({ ...x, busy: false, err: e instanceof Error ? e.message : String(e) }));
    } finally {
      busy.current = false;
      if (again.current) { again.current = false; void run(); }
    }
  }, [off, setS]);

  // After each change, wait a moment so a burst of taps is one write.
  useEffect(() => {
    if (!key) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void run(), 2000);
    return () => clearTimeout(timer.current);
  }, [s, key, run]);

  // Read the sheet now and then while the page is shown, and when it comes back.
  useEffect(() => {
    if (!key) return;
    const tick = () => { if (document.visibilityState === "visible") void run(); };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); window.removeEventListener("online", tick); };
  }, [key, run]);

  return { status, now: run };
}
