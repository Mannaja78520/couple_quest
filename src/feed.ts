// One line of history in words, in the chosen language. Used by the history list and by notifications.
import { fmt, type Text } from "./text";
import { player, type FeedItem, type State } from "./store";

export function feedText(t: Text, s: State, f: FeedItem) {
  const by = f.by ? player(s, f.by).name : "";
  const [kind, a = "", b = "", c = ""] = f.text.split("|");
  switch (kind) {
    case "start": return t.fStart;
    case "stamp": return fmt(t.fStamp, { by, card: a, n: b, reason: c });
    case "redeem": return fmt(t.fRedeem, { by, card: a, reward: b });
    case "quest-new": return fmt(t.fQuestNew, { by, title: a });
    case "quest-sent": return fmt(t.fQuestSent, { by, title: a });
    case "quest-done": return fmt(t.fQuestDone, { title: a });
    case "heart": return fmt(t.fHeart, { by, text: a });
    case "ask-give": return fmt(t.fAskGive, { by, card: a, n: b });
    case "ask-stamps": return fmt(t.fAskStamps, { by, card: a, n: b });
    case "ask-redeem": return fmt(t.fAskRedeem, { by, reward: b });
    case "ask-coupon": return fmt(t.fAskCoupon, { by, text: a });
    case "ask-no": return fmt(t.fAskNo, { by, text: a });
    case "coupon": return fmt(t.fCoupon, { by, text: a });
    case "unstamp": return fmt(t.fUnstamp, { by, card: a, n: b });
    case "unheart": return fmt(t.fUnheart, { by, n: a });
    default: return f.text;
  }
}
