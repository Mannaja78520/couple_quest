# Product

<!-- impeccable:product-schema 1 -->

> Inferred from the owner's brief and the existing app (owner was away; no interview round ran). Every fact below is marked inferred until the owner confirms it.

## Platform

web

## Users
(inferred) Two partners in a relationship, mostly on their phones, in short moments during the day: after one did something nice, before a date, at night in bed. One partner often sets things up (cards, quests); both use it.

## Product Purpose
(inferred) A shared, playful record of the small deals couples already make in chat: "do this and you earn a stamp", "10 stamps = a reward". It turns those promises into stamp cards, quests and hearts so nothing is forgotten and rewards actually get claimed. Success: the couple opens it daily, and stamps and rewards match what they agreed.

## Positioning
(inferred) Not a habit tracker or a to-do app. It is a paper stamp card between two people, with the rules the couple wrote themselves, and every action shows who gave it to whom.

## Operating Context
(inferred) Phone in one hand, often in a chat app at the same time. Each person picks "who am I" on their own device. Data lives in the browser (localStorage); moving data between phones is an export/import code. No server, no account.

## Capabilities and Constraints
- Stamp cards: each card has an owner, a giver, a slot count, how to earn, and rewards that cost stamps or full sheets.
- Quests: one-time or daily tasks with a doer, a giver, a reward text and stamps; states are open, sent for approval, done.
- Hearts: short notes from one partner to the other.
- Feed of recent actions.
- Settings: names, emoji, cards, rules, language, theme, export/import, reset.
- Four languages: Thai (default), English, Chinese, Japanese.
- Static site on GitHub Pages; Vite + React + TypeScript; Chrome 93+; no new libraries or fonts unless really needed.
- Public repo: no real names, chats, photos or private data in code or fixtures.

## Brand Commitments
(inferred) Name "Couple Quest". Warm, playful, a little silly, never childish or corporate. Emoji are user content (card and reward icons the couple chose).

## Evidence on Hand
Default data in `public/data/couple.json` is fictional ("เรา" and "แฟน"). No real testimonials, photos or screenshots may be committed.

## Product Principles
1. The couple's own rules win: everything is editable in the app, no code.
2. Every action says who did it for whom.
3. Fast on a phone: one tap to give a stamp.
4. Joy at the right moments (reward claimed, quest approved), quiet the rest of the time.

## Accessibility & Inclusion
(inferred) WCAG AA contrast, keyboard reachable, respects reduced motion, works at 320px and 200% zoom, Thai script must never clip.
