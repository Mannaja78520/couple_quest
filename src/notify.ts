// Notifications on the device (the ones outside the page).
// They work while the app is open or in the background. A closed app needs a push server, which this app does not have.

export const canNotify = () => "serviceWorker" in navigator && "Notification" in window;
export const notifyOn = () => canNotify() && Notification.permission === "granted" && wanted();
export const notifyBlocked = () => canNotify() && Notification.permission === "denied";

const KEY = "cq-notify";
function wanted() { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } }

export function startWorker() {
  if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("./sw.js").catch(() => {});
}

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
    await reg.showNotification(title, { body, tag, icon: "./icon-192.png", badge: "./icon-192.png", data: { url } });
  } catch { /* the pop-up in the app still tells them */ }
}
