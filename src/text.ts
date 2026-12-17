// All words shown on screen, in 4 languages. Edit the text here.
export const LANGS = { th: "ไทย", en: "English", zh: "中文", ja: "日本語" } as const;
export type Lang = keyof typeof LANGS;

export const TEXT: Record<Lang, {
  title: string; subtitle: string; compatibility: string; rewards: string; soon: string;
  help: string; helpBody: string; close: string;
}> = {
  th: {
    title: "Couple Quest", subtitle: "ความเข้ากันได้และรางวัลของเราสองคน",
    compatibility: "ความเข้ากันได้", rewards: "รางวัล", soon: "กำลังจะมา",
    help: "วิธีใช้", helpBody: "ตอนนี้เป็นหน้าเริ่มต้น เลือกภาษาได้ที่มุมบน ส่วนความเข้ากันได้และรางวัลกำลังสร้างอยู่", close: "ปิด",
  },
  en: {
    title: "Couple Quest", subtitle: "Compatibility and rewards for the two of us",
    compatibility: "Compatibility", rewards: "Rewards", soon: "Coming soon",
    help: "Help", helpBody: "This is the starting page. Pick a language at the top. Compatibility and rewards are still being built.", close: "Close",
  },
  zh: {
    title: "Couple Quest", subtitle: "我们两个人的契合度与奖励",
    compatibility: "契合度", rewards: "奖励", soon: "即将推出",
    help: "帮助", helpBody: "这是起始页面。可在顶部选择语言。契合度和奖励功能正在制作中。", close: "关闭",
  },
  ja: {
    title: "Couple Quest", subtitle: "ふたりの相性とごほうび",
    compatibility: "相性", rewards: "ごほうび", soon: "準備中",
    help: "ヘルプ", helpBody: "これは最初のページです。言語は上部で選べます。相性とごほうびの機能は制作中です。", close: "閉じる",
  },
};
