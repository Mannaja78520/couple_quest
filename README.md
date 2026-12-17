# Couple Quest

เว็บแอปเรื่องความเข้ากันได้และรางวัลของเราสองคน (Vite + React + TypeScript)

เปิดเว็บ: https://mannaja78520.github.io/couple-quest/

## รันในเครื่อง

ต้องมี [Node.js](https://nodejs.org) 22 ขึ้นไป

```powershell
git clone https://github.com/Mannaja78520/couple-quest.git
```

```powershell
cd couple-quest
```

```powershell
npm install
```

```powershell
npm run dev
```

แล้วเปิด http://localhost:5173

## อยากแก้อะไร แก้ที่ไหน

| อยากแก้ | ไฟล์ |
|---|---|
| ข้อความบนเว็บ (4 ภาษา) | `src/text.ts` |
| สี หน้าตา | `src/style.css` |
| โครงหน้า ปุ่ม ฟีเจอร์ | `src/App.tsx` |
| กฎของ AI | `AI_RULES.md` |

## ส่งงานขึ้นเว็บ

1. สร้าง branch ใหม่ แก้ แล้ว push
2. เปิด Pull Request และติด label `auto-merge`
3. ถ้า CI เขียว GitHub จะ merge ให้เอง แล้วอัปเดตเว็บให้เอง

label `auto-merge` ใช้ได้เมื่อเจ้าของ repo หรือ collaborator ที่มีสิทธิ์เขียนเป็นคนติด

## ระวัง

repo นี้ public ทุกคนเห็นทุกไฟล์ ห้ามใส่รหัสผ่าน API key รูป แชท หรือข้อมูลส่วนตัว
