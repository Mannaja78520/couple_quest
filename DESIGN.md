# Design

Theme: an airmail letter. Quests are postcards sent between two people. Red and blue
airmail stripes, a postmark stamp when a quest is done.

## Tokens (`src/style.css` `:root`)

- Colors: `--paper`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`, `--soft`.
  Dark theme overrides the same names.
- People: `--ink-a` (red ink, person 1) and `--ink-b` (blue ink, person 2). Never the
  only signal: an avatar or name always sits next to the color.
- `--on-ink`: text on an `--ink-a` fill (white in light, dark navy in dark).
- State: `--ok`, `--warn`, `--err`. Only for state, never decoration.
- Radius: `--r` 14px, `--r-sm` 10px. Spacing: 4 / 8 / 12 / 16 / 24 / 32.
- Motion: `--ease-out` cubic-bezier(0.23, 1, 0.32, 1), `--ease-in-out`
  cubic-bezier(0.77, 0, 0.175, 1), `--press` 140ms.

## Structure

- Header: who I am + Help. Everything else is in Settings, folded.
- Quest card: one main button, then "Edit" and ⋯ (share, delete).
- Nothing is paid until the other person accepts a request. A person never
  confirms their own request, and a confirm button only shows when one is waiting.
- Pop-ups are in the page (`SheetHost`, one native `<dialog>`), never `alert` or
  `confirm`. Order: are you sure, opened request, what you got, waiting requests.

## Motion

| What | Motion | Why |
| --- | --- | --- |
| Button press | `scale(.97)`, 140ms ease-out | Feedback |
| Tab switch | fade 180ms, no movement | Used often, keep it quiet |
| Quest form / reward row | fade + `scale(.97)`, 200ms | New thing appears |
| New quest card | drop 10px + fade, 250ms | Shows where it landed |
| Postmark / stamp | scale down from 1.4 + fade, 300ms | Rare reward moment |
| Sheet | slide 24px + fade, 320ms in, 200ms out, CSS transition | Can turn around halfway |
| Pop card after a request or confirm | short bounce | Feedback for a rare moment |
| Hearts / confetti | JS particles | Rare; skipped under reduced motion |

- Hover rules live in `@media (hover: hover) and (pointer: fine)`.
- `prefers-reduced-motion: reduce`: no movement, opacity only, no particles.
- Nothing animates from `scale(0)`. Only `transform` and `opacity` animate.

## Checks

- 320 / 360 / 390 / 768 / 1440, light and dark, no sideways scroll.
- `?data=worst`, `?data=empty`, `?data=demo` (dev only) for break-ui checks.
- Chrome 93: no `:has`, `color-mix`, `@container`; `dvh` with a `vh` fallback.
