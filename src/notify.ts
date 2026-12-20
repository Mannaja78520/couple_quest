// Notifications on the device (the ones outside the page).
// They work while the app is open or in the background. A closed app needs a push server, which this app does not have.
// The small status-bar icon (badge) must be white on clear, or Android shows a plain white square.

/** Closed-app alerts through the ntfy app. Hidden for now (2026-12-20); set true to bring the Settings card and the sending back, and restore the ntfy line in Help (text.ts). */
export const PUSH_ON = false;

export const canNotify = () => "serviceWorker" in navigator && "Notification" in window;
export const notifyOn = () => canNotify() && Notification.permission === "granted" && wanted();
export const notifyBlocked = () => canNotify() && Notification.permission === "denied";

const KEY = "cq-notify";
function wanted() { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } }

export function startWorker() {
  if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("./sw.js").catch(() => {});
}

const PREVIEW = "cq-notify-text";
/** Show what was sent (on) or only "{name} sent you a message" (off). Kept on this phone only. */
export function previewOn() { try { return localStorage.getItem(PREVIEW) !== "off"; } catch { return true; } }
export function setPreview(on: boolean) { try { localStorage.setItem(PREVIEW, on ? "on" : "off"); } catch { /* optional */ } }

/** Call from a tap: browsers only ask for permission then. */
export async function setNotify(on: boolean): Promise<boolean> {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* optional */ }
  if (!on || !canNotify()) return false;
  await navigator.serviceWorker.register("./sw.js");
  return (await Notification.requestPermission()) === "granted";
}

export async function notify(title: string, body: string, tag: string) {
  if (!notifyOn()) return;
  const url = location.origin + location.pathname;
  try {
    // Chrome on Android only allows notifications made by a service worker.
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, tag, icon: "./icon-192.png", badge: "./badge-96.png", data: { url } });
  } catch { /* the pop-up in the app still tells them */ }
}

/* ---------- closed-app alerts through the free ntfy app (ntfy.sh) ---------- */
// A web page can't wake a closed phone by itself. The ntfy app can: each person subscribes to their own secret topic,
// and the other phone posts a short "who did what" line there. ntfy.sh is a public free server: never send real content.

export const newTopic = () => `cq${Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join("")}`;
export const topicLink = (topic: string) => `https://ntfy.sh/${topic}`;

export async function ntfy(topic: string, message: string): Promise<boolean> {
  const home = location.origin + location.pathname;
  try {
    const r = await fetch("https://ntfy.sh/", {
      method: "POST",
      body: JSON.stringify({ topic, title: "Couple Quest", message, click: home, icon: new URL("icon-192.png", home).href, tags: ["love_letter"] }),
    });
    return r.ok;
  } catch { return false; }
}
