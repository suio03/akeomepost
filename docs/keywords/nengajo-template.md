# 年賀状 テンプレート（2027 無料・登録不要）

- Market / language: Japan / Japanese
- Started: 2026-12-14
- Page: `/nengajo-template` (`src/routes/nengajo-template.tsx`, picture maker `src/lib/templatePic.ts`)
- Now: live since 2026-12-13 14:37 UTC (CF version 864f1502). Not committed yet. Owner: no baseline, no ChatGPT tracking.

## Steps

| # | Step | Status | Date | Output |
|---|---|---|---|---|
| 0 | Search demand (Semrush JP, Google autocomplete) | done: 年賀状 テンプレート family ~163K/mo; 年賀状 無料 テンプレート 登録不要 8.1K; 2027 variants in autocomplete | 2026-12-14 | `gpt-researcher/rounds/2026-12-14-nengajo-template-jp.md` |
| 2a | ChatGPT questions (Q01–Q11 ×3, Q04 rephrasings ×10) | done | 2026-12-13/14 | `gpt-researcher/tools/keywords/nengajo-template-jp.tsv` |
| 2b | ChatGPT report and experiment registration | done | 2026-12-14 | `gpt-researcher/experiments/2026-12-14-akeomepost-nengajo-template.md` |
| 3 | Build the tool page | done locally | 2026-12-14 | |
| 4 | Pre-launch baseline | skipped (user) | 2026-12-13 | |
| 5 | Deploy | done | 2026-12-13 | pnpm run deploy |

## Frozen until 14 days after launch

- Title: 年賀状 2027 無料テンプレート｜登録不要・スマホで作ってダウンロード・印刷
- H1: 年賀状 2027 無料テンプレート（登録不要）
- First sentence = meta description: 2027年（令和九年・未年）の年賀状を、登録不要・無料のテンプレートで。スマホで絵柄・デザイン・賀詞・色を選ぶだけで、はがきサイズ（100×148mm）の画像をダウンロードしたり、そのまま印刷したりできます。

## Product facts the page claims

- 24 stamps × 4 designs × 6 greetings × 5 colours, the same parts a letter in a post uses; drawn by `face()` in `src/lib/albumPic.ts`.
- PNG 1000×1480 (100×148 mm at ~254 dpi), 640 px stamps from `public/stickers/hd/` (made from `design/stickers-src/`).
- Print: one hagaki page, `@page { size: 100mm 148mm; margin: 0 }`, only on this page. Not available inside in-app browsers (says so).
- No photo, no address side, no 商用 claim.
- Events (Recount): `template_saved`, `template_printed` (props sticker, greet, tone, design), `template_to_post`.

## Decisions

- 2026-12-14: user asked whether we could offer templates ourselves (「难道我们不能提供吗？」) and then 「开始做吧」.
- 2026-12-13: user: 「不用跑基线。也不问gpt。直接上线就好了。」 Deployed without baseline; no daily ChatGPT tracking.
