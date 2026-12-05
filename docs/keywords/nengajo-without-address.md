# 住所を知らない人に年賀状を送る方法

- Market / language: Japan / Japanese
- Started: 2026-12-05
- Mode: default stops
- Now: stopped. No volume for this keyword; the fallback デジタル年賀状 無料 has an intent mismatch (card designers). Waiting on user.

## Steps

| # | Step | Status | Date | Output |
|---|---|---|---|---|
| 0 | Search demand (Keyword Planner, JP/ja) | done: below threshold | 2026-12-05 | `gpt-researcher/rounds/2026-12-05-gkp-nengajo-jp.tsv` |
| 2a | ChatGPT questions | skipped (user) | 2026-12-05 | |
| 2b | ChatGPT report and experiment registration | skipped (user) | 2026-12-05 | |
| 1 | Google SERP research (on デジタル年賀状 無料) | done: intent mismatch | 2026-12-05 | `docs/serp-digital-nengajo-free.md` |
| 3–10 | | todo | | |

## Decisions

- 2026-12-05: user chose the full keyword-launch flow for three keywords (this one, 年賀状じまい 代わり, デジタル年賀状 無料), this one first.

- 2026-12-05: user: 「那么我觉得直接跳过 gpt 的吧。」 ChatGPT research skipped; title/H1 from SERP.

## Open items

- Keyword Planner returned no data for 「年賀状 住所 知らない」 and 「年賀状 住所なし」 (below 100 or none). Proposed: fold "no address needed" into the デジタル年賀状 page as a condition — waits on user.
