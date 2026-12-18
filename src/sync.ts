// Keeps two phones the same, without an account or our own server.
// Each phone locks its data (AES-GCM) with a key that only the pair link holds, then leaves one locked copy
// on free public MQTT brokers. The other phone picks it up at once, or the next time it opens the app.
// The brokers see only locked bytes. They are free test servers: if one is down the other one is used,
// and both phones always keep their own full copy.
import { looksRight, outgoing } from "./merge";
import type { State } from "./store";

const BROKERS = ["wss://broker.hivemq.com:8884/mqtt", "wss://test.mosquitto.org:8081/mqtt"];
const KEY = "cq-pair", DEVICE = "cq-device";

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/* ---------- the pair key ---------- */

export function newPairKey(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}
export const pairLink = (key: string) => `${location.origin}${location.pathname}#pair=${key}`;
export const pairKeyFrom = (hash: string) => hash.match(/^#pair=([0-9a-f]{64})$/)?.[1] ?? null;

export function savedPair(): string | null {
  try { const v = localStorage.getItem(KEY); return v && /^[0-9a-f]{64}$/.test(v) ? v : null; } catch { return null; }
}
export function savePair(key: string | null) {
  try { if (key) localStorage.setItem(KEY, key); else localStorage.removeItem(KEY); } catch { /* works until the page closes */ }
}
function deviceId(): string {
  let v = "";
  try { v = localStorage.getItem(DEVICE) ?? ""; } catch { /* use a new one */ }
  if (!/^[0-9a-f]{16}$/.test(v)) {
    v = hex(crypto.getRandomValues(new Uint8Array(8)));
    try { localStorage.setItem(DEVICE, v); } catch { /* optional */ }
  }
  return v;
}

async function secrets(key: string) {
  const digest = (x: string) => crypto.subtle.digest("SHA-256", enc.encode(`${x}:${key}`));
  const aes = await crypto.subtle.importKey("raw", await digest("lock"), "AES-GCM", false, ["encrypt", "decrypt"]);
  return { aes, topic: `cq1/${hex(new Uint8Array(await digest("topic"))).slice(0, 40)}` };
}
async function lock(aes: CryptoKey, txt: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, enc.encode(txt)));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return out;
}
const unlock = async (aes: CryptoKey, d: Uint8Array<ArrayBuffer>) =>
  dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.slice(0, 12) }, aes, d.slice(12)));

/* ---------- a very small MQTT 3.1.1 client (connect, subscribe, publish, ping) ---------- */

const str = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head: number, ...parts: ArrayLike<number>[]) {
  let n = parts.reduce((sum, p) => sum + p.length, 0);
  const len: number[] = [], total = n;
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; len.push(b); } while (n);
  const out = new Uint8Array(1 + len.length + total);
  out[0] = head; out.set(len, 1);
  let at = 1 + len.length;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

class Broker {
  private ws?: WebSocket;
  private up = false;
  private tries = 0;
  private timer = 0;
  private ping = 0;
  private heard = 0;
  private pid = 0;
  private last?: Uint8Array;
  private sent?: Uint8Array;
  private ended = false;
  constructor(private url: string, private topic: string, private dev: string,
    private onData: (d: Uint8Array<ArrayBuffer>) => void, private onStatus: () => void) { this.open(); }
  get ready() { return this.up; }

  private open() {
    if (this.ended) return;
    clearTimeout(this.timer);
    let ws: WebSocket;
    try { ws = new WebSocket(this.url, "mqtt"); } catch { this.retry(); return; }
    this.ws = ws;
    ws.binaryType = "arraybuffer";
    let buf = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, str("MQTT"), [4, 2, 0, 60], str(`cq${this.dev}${Math.random().toString(36).slice(2, 7)}`)));
    ws.onmessage = (e) => {
      this.heard = Date.now();
      const d = new Uint8Array(e.data as ArrayBuffer);
      const all = new Uint8Array(buf.length + d.length);
      all.set(buf); all.set(d, buf.length); buf = all;
      for (;;) {
        let i = 1, n = 0, k = 1, b: number;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * k; k *= 128; } while (b & 128);
        if (buf.length < i + n) return;
        const head = buf[0], body = buf.slice(i, i + n);
        buf = buf.slice(i + n);
        this.read(ws, head, body);
      }
    };
    ws.onclose = () => { if (this.ws === ws) { this.down(); this.retry(); } };
  }
  private read(ws: WebSocket, head: number, body: Uint8Array<ArrayBuffer>) {
    const type = head >> 4;
    if (type === 2) {
      if (body[1] !== 0) { ws.close(); return; }
      this.up = true; this.tries = 0;
      ws.send(packet(0x82, [0, 9], str(`${this.topic}/#`), [1]));
      this.ping = window.setInterval(() => {
        if (Date.now() - this.heard > 70000) { ws.close(); return; } // the line is dead but nobody said so
        if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0]));
      }, 25000);
      this.push();
      this.onStatus();
    } else if (type === 3) {
      const tl = (body[0] << 8) | body[1];
      const from = dec.decode(body.slice(2, 2 + tl));
      let at = 2 + tl;
      if ((head >> 1) & 3) { ws.send(packet(0x40, [body[at], body[at + 1]])); at += 2; }
      if (!from.endsWith(this.dev) && body.length > at + 12) this.onData(body.slice(at));
    }
  }
  private down() {
    clearInterval(this.ping);
    this.up = false; this.sent = undefined;
    this.onStatus();
  }
  private retry() {
    if (this.ended) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.open(), Math.min(60000, 1500 * 2 ** this.tries++));
  }
  private push() {
    if (!this.up || !this.last || this.last === this.sent || this.ws?.readyState !== 1) return;
    this.pid = (this.pid % 65000) + 10;
    this.ws.send(packet(0x33, str(`${this.topic}/${this.dev}`), [this.pid >> 8, this.pid & 255], this.last));
    this.sent = this.last;
  }
  /** Leave this copy on the broker. It stays there until the next one replaces it. */
  publish(d: Uint8Array) { this.last = d; this.push(); }
  /** The page is back (tab shown, network on): do not wait for the timer. */
  wake() {
    if (this.up && Date.now() - this.heard < 40000) return;
    const old = this.ws;
    this.ws = undefined;
    if (this.up) this.down();
    this.tries = 0;
    old?.close();
    this.open();
  }
  close() {
    this.ended = true;
    clearTimeout(this.timer); clearInterval(this.ping);
    this.ws?.close();
  }
}

/* ---------- what the app uses ---------- */

export type Link = { send: (s: State) => void; close: () => void };
export type LinkStatus = { online: boolean; partnerAt: number }; // partnerAt = when the other phone last sent something

export function connect(key: string, onState: (s: State) => void, onStatus: (x: LinkStatus) => void): Link {
  let ended = false, aes: CryptoKey | null = null, brokers: Broker[] = [], timer = 0, last = "", waiting: State | null = null;
  let partnerAt = 0;
  const dev = deviceId();
  const tell = () => { if (!ended) onStatus({ online: brokers.some((b) => b.ready), partnerAt }); };

  async function flush() {
    if (!aes || !waiting || ended) return;
    const txt = JSON.stringify(outgoing(waiting));
    waiting = null;
    if (txt === last) return;
    last = txt;
    const data = await lock(aes, JSON.stringify({ at: Date.now(), s: txt }));
    if (!ended && last === txt) brokers.forEach((b) => b.publish(data));
  }
  async function got(d: Uint8Array<ArrayBuffer>) {
    try {
      const m = JSON.parse(await unlock(aes!, d)) as { at: number; s: string };
      const s: unknown = JSON.parse(m.s);
      if (ended || !looksRight(s)) return;
      if (m.at > partnerAt) { partnerAt = m.at; tell(); }
      onState(s);
    } catch { /* not ours, or broken: ignore */ }
  }
  const wake = () => { if (document.visibilityState === "visible") brokers.forEach((b) => b.wake()); };

  secrets(key).then((x) => {
    if (ended) return;
    aes = x.aes;
    brokers = BROKERS.map((u) => new Broker(u, x.topic, dev, (d) => void got(d), tell));
    void flush();
  }).catch(() => tell());
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);

  return {
    send(s) { waiting = s; clearTimeout(timer); timer = window.setTimeout(() => void flush(), 400); },
    close() {
      ended = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      brokers.forEach((b) => b.close());
    },
  };
}
