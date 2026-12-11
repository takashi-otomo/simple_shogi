# pdf-code: PDF 掲載コードの書き写し（無修正）

`AI駆動開発のUI設計比較.pdf`（Gemini 会話の書き出し, 2026-12-10 22:24, 全33ページ）に掲載されたコードを、
検証のために **修正せず** 書き写したものです。訂正版は `../../` 配下の各ドキュメントを参照してください。

| ファイル | PDF の掲載箇所 |
|---|---|
| scripts/manual/highlight.ts | p.1–3 「2. 赤枠・番号バッジ付与ヘルパー」 |
| scripts/manual/capture-order-guide.preview.ts | p.3–4 「3. マニュアル撮影シナリオ」（PREVIEW_URL / ?mode=manual 版） |
| scripts/manual/capture-order-guide.route.ts | p.24–26 「1. APIモック内蔵の撮影スクリプト」（page.route 版） |
| src/mocks/manual-seeds.ts | p.8–9 |
| src/mocks/handlers.ts | p.10 |
| src/mocks/browser.v1.ts | p.10–11（訂正前） |
| src/mocks/mode.ts | p.14 「A. モード判定の分離」（訂正版） |
| src/mocks/browser.v2.ts | p.13 矛盾④の訂正方針に基づく browser.ts（PDF に全文なし。mode 判定を除いた最小形） |
| src/components/MockProvider.v1.tsx | p.11（訂正前） |
| src/components/MockProvider.v2.tsx | p.14–15 「B. Hydration Mismatch を解消した」 |
| src/app/layout.tsx | p.11–12 |
| workflows/update-manual-screenshots.v1.yml | p.4–5 |
| workflows/update-manual-screenshots.v2.yml | p.19–21（完全版） |
| workflows/pen-preview.full.yml | p.16–19（R2 / Slack 版） |
| workflows/update-manual-screenshots.localhost.yml | p.26–28（4ツール最小構成） |
| workflows/pen-preview.minimal.yml | p.28–30（4ツール最小構成） |

注: p.6 の SKILL.md は PDF 上で行末が切れているため、ここには含めていません（`../../03-generate-manual-skill.md` 参照）。
`@/` は `src/` を指す前提（tsconfig paths）です。
