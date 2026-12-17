// Small celebration effects made with plain DOM + CSS (no library).
// Each particle is a span that flies out from a point and removes itself.

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

let layer: HTMLDivElement | null = null;
function getLayer() {
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "fx-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
}

/** Throw emoji out from the middle of `from` (an element) or from the screen center. */
export function burst(from: Element | null, emojis: string[] = ["💖", "✨", "💗", "⭐"], count = 18) {
  if (reduced()) return;
  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
  const box = getLayer();
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    s.className = "fx";
    s.textContent = emojis[i % emojis.length];
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 60 + Math.random() * 90;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    s.style.setProperty("--dy", `${Math.sin(angle) * dist - 40}px`);
    s.style.setProperty("--rot", `${Math.random() * 360 - 180}deg`);
    s.style.setProperty("--d", `${700 + Math.random() * 500}ms`);
    s.style.fontSize = `${16 + Math.random() * 14}px`;
    s.addEventListener("animationend", () => s.remove());
    box.appendChild(s);
  }
}

/** Confetti rain over the whole screen, for big moments (quest done, reward redeemed). */
export function confetti(count = 40) {
  if (reduced()) return;
  const box = getLayer();
  // Airmail colors: red ink, blue ink, navy, white paper.
  const colors = ["#d23b33", "#2b5bd7", "#1b2a4a", "#ffffff", "#d23b33", "#2b5bd7"];
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    s.className = "confetti";
    s.style.left = `${Math.random() * 100}vw`;
    s.style.background = colors[i % colors.length];
    s.style.setProperty("--d", `${1200 + Math.random() * 1200}ms`);
    s.style.setProperty("--delay", `${Math.random() * 300}ms`);
    s.style.setProperty("--x", `${Math.random() * 120 - 60}px`);
    s.style.setProperty("--rot", `${Math.random() * 720}deg`);
    s.addEventListener("animationend", () => s.remove());
    box.appendChild(s);
  }
}
