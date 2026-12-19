// Dev-only test data for the ?data= switch (see QaBar in App.tsx). Never saved, never shipped as real data.
// All names and emails here are made up.
import { today, type CardType, type Quest, type State } from "../store";

export const QA_MODES = ["demo", "worst", "empty"] as const;
export type QaMode = (typeof QA_MODES)[number];

const H = 3600_000;
const now = Date.now();

const cards: CardType[] = [
  {
    id: "good", title: "Good partner card", emoji: "💖", owner: "a", giver: "b", slots: 10, color: "#e0567a",
    howToEarn: "Do something kind", rewards: [{ id: "r1", emoji: "🍰", name: "Cake", need: 10, unit: "stamps", spend: true }],
  },
];

function base(): State {
  return {
    version: 1, me: "a", rules: [], cards, sheets: [], hearts: [], coupons: [], accounts: [], seen: {},
    players: [
      { id: "a", name: "Mochi", emoji: "🐱" },
      { id: "b", name: "Puddin", emoji: "🐶" },
    ],
    quests: [], feed: [],
  };
}

function demo(): State {
  const s = base();
  const q = (o: Partial<Quest> & Pick<Quest, "id" | "title">): Quest => ({
    emoji: "📜", detail: "", doer: "a", giver: "b", repeat: "once", rewardText: "", stamps: 0, cardId: "",
    createdAt: now - H, by: "b", ...o,
  });
  s.quests = [
    q({ id: "q1", emoji: "🍳", title: "Cook breakfast", urgent: true, rewards: [{ kind: "hearts", n: 3 }] }),
    q({ id: "q2", emoji: "🧹", title: "Clean the room", rewards: [{ kind: "stamps", cardId: "good", n: 2 }] }),
    q({ id: "q3", emoji: "🚶", title: "Evening walk", repeat: "daily", doer: "b", giver: "a", by: "a" }),
  ];
  s.asks = [
    { id: "k1", at: now - 60_000, kind: "give", from: "b", to: "a", ref: "good", n: 2, text: "You made dinner", state: "wait" },
    { id: "k2", at: now - 2 * H, kind: "stamps", from: "a", to: "b", ref: "good", n: 1, text: "Washed the dishes", state: "wait" },
  ];
  s.feed = [{ id: "f1", at: now - H, by: "b", emoji: "📜", text: "quest-new|Cook breakfast" }];
  s.chat = [
    { id: "m1", at: now - 3 * H, from: "b", text: "Good morning ☀️" },
    { id: "m2", at: now - 3 * H + 30_000, from: "a", text: "Morning! Coffee?", re: { b: "❤️" } },
    { id: "m3", at: now - 3 * H + 60_000, from: "b", text: "", sticker: "morning" },
    { id: "m4", at: now - 20 * 60_000, from: "a", text: "Dinner at 7?", reply: "m3" },
    { id: "m5", at: now - 19 * 60_000, from: "a", text: "🥰" },
    { id: "m6", at: now - 60_000, from: "b", text: "Yes!! See you", re: { a: "😂" } },
  ];
  s.chatSeen = { a: now - 2 * 60_000, b: now - 60_000 };
  return s;
}

function worst(): State {
  const s = base();
  s.players = [
    { id: "a", name: "Aleksandra Wiśniewska-Kowalczyk", emoji: "🐱", pic: "data:image/png;base64,broken" },
    { id: "b", name: "J", emoji: "🐶" },
  ];
  s.accounts = [{ id: "b", user: "j", salt: "", hash: "", email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com" }];
  const long = "Plan the whole anniversary weekend, book the train, the small guesthouse by the river, and the dinner place";
  s.quests = [
    {
      id: "w1", emoji: "🎯", title: long.slice(0, 80), detail: (long + " ").repeat(3).slice(0, 300),
      doer: "a", giver: "b", repeat: "once", rewardText: "", stamps: 0, cardId: "", urgent: true, by: "b", createdAt: now - 60_000,
      rewards: [
        { kind: "stamps", cardId: "good", n: 99 }, { kind: "hearts", n: 1 },
        { kind: "coupon", text: "One full day where you choose every meal, every movie and every place we go" },
        { kind: "gift", text: "ของขวัญเซอร์ไพรส์ที่ยังไม่บอกตอนนี้ แต่รับรองว่าชอบแน่นอน" },
      ],
    },
    {
      id: "w2", emoji: "🛒", title: "Supercalifragilisticexpialidocious-shopping-list-item", detail: "",
      doer: "b", giver: "a", repeat: "daily", rewardText: "", stamps: 0, cardId: "", by: "a", createdAt: now - 5 * H,
      days: {}, rewards: [],
    },
    {
      id: "w3", emoji: "📚", title: "อ่านหนังสือด้วยกัน", detail: "", doer: "a", giver: "b", repeat: "once",
      rewardText: "Old style reward text", stamps: 1, cardId: "good", status: "waiting", by: "b", createdAt: now - 30 * H,
    },
    {
      id: "w4", emoji: "💌", title: "Write a letter", detail: "", doer: "a", giver: "b", repeat: "once",
      rewardText: "", stamps: 0, cardId: "", status: "done", by: "b", createdAt: now - 90 * H, rewards: [{ kind: "hearts", n: 1000 }],
    },
  ];
  for (let i = 0; i < 12; i++)
    s.quests.push({
      id: `wx${i}`, emoji: "🫶", title: `Small thing ${i + 1}`, detail: "", doer: i % 2 ? "a" : "b", giver: i % 2 ? "b" : "a",
      repeat: "once", rewardText: "", stamps: 0, cardId: "", by: i % 2 ? "b" : "a", createdAt: now - i * H,
      rewards: [{ kind: "hearts", n: (i % 5) + 1 }],
    });
  s.asks = [
    { id: "k1", at: now - 60_000, kind: "quest", from: "b", to: "a", ref: "w2", day: today(), text: "Supercalifragilisticexpialidocious-shopping-list-item", state: "wait" },
    { id: "k2", at: now - H, kind: "stamps", from: "b", to: "a", ref: "good", n: 99, text: long, state: "wait" },
    { id: "k3", at: now - H, kind: "quest", from: "a", to: "b", ref: "w3", text: "อ่านหนังสือด้วยกัน", state: "wait" },
    { id: "k4", at: now - 3 * H, kind: "stamps", from: "a", to: "b", ref: "good", n: 1, text: long, state: "yes" },
    { id: "k5", at: now - 4 * H, kind: "quest", from: "a", to: "b", ref: "w4", text: "Write a letter", state: "yes", got: [long] },
    { id: "k6", at: now - 5 * H, kind: "coupon", from: "a", to: "b", ref: "c2", text: "Massage", state: "no" },
  ];
  s.coupons = [
    { id: "c1", at: now - H, owner: "a", from: "b", text: "One full day where you choose every meal, every movie and every place we go" },
    { id: "c2", at: now - 9 * H, owner: "a", from: "b", text: "Massage", used: now - 2 * H },
  ];
  s.hearts = Array.from({ length: 30 }, (_, i) => ({ id: `h${i}`, at: now - i * H, from: i % 2 ? "a" : "b", to: i % 2 ? "b" : "a", text: i === 0 ? long : "" }));
  s.chat = Array.from({ length: 60 }, (_, i) => ({
    id: `m${i}`, at: now - (60 - i) * 7 * 60_000, from: i % 3 ? "a" : "b",
    text: i % 9 === 0 ? (long + " ").repeat(6) : i % 7 === 0 ? "Supercalifragilisticexpialidociouswithoutanyspacesatallforlayout" : `ข้อความที่ ${i + 1}`,
    sticker: i % 11 === 5 ? "us" : undefined, reply: i % 8 === 4 ? `m${i - 3}` : i === 10 ? "gone" : undefined,
    re: i % 5 === 0 ? { a: "❤️", b: "😮" } : undefined,
  }));
  s.feed = Array.from({ length: 45 }, (_, i) => ({ id: `f${i}`, at: now - i * H, by: i % 2 ? "a" : "b", emoji: "📜", text: `quest-new|${i === 0 ? long : `Quest ${i}`}` }));
  return s;
}

function empty(): State {
  return base();
}

export function qaState(mode: QaMode): State {
  return mode === "worst" ? worst() : mode === "empty" ? empty() : demo();
}
