# AI 駆動開発の UI 設計・マニュアル自動化ワークフロー（PDF 検証ドキュメント）

`AI駆動開発のUI設計比較.pdf` に書かれた内容を整理し、**記載どおりに再現・実現できるか** を実際に動かして確かめた記録です。
矛盾や誤りは訂正し、動くことを確認した訂正版のコードを `reference/` に置いています。

## 元資料

| 項目 | 内容 |
|---|---|
| ファイル | `AI駆動開発のUI設計比較.pdf`（33 ページ） |
| 正体 | Gemini との会話の書き出し（`gemini.google.com/app/9da9888a8ae9acb1`、2026-12-10 22:24 印刷） |
| 範囲 | 会話の **途中から** の抜粋。冒頭の「UI 設計ツールの比較」そのものや、PDF 内で言及される「pen-previews 孤立ブランチ方式の YAML」は PDF に含まれていない（→ [07 訂正一覧](./07-corrections.md) の N22） |

## ドキュメント構成

| ファイル | 内容 |
|---|---|
| [01-overview.md](./01-overview.md) | PDF が提案する全体像（フェーズ・ツールの役割・4 ツール最小構成・DB 依存の扱い） |
| [02-annotated-screenshots.md](./02-annotated-screenshots.md) | Playwright で赤枠・番号バッジ付きスクリーンショットを撮る仕組み |
| [03-generate-manual-skill.md](./03-generate-manual-skill.md) | マニュアルと撮影スクリプトを生成する Claude Code Skill |
| [04-api-mocking.md](./04-api-mocking.md) | 撮影データの固定（MSW の `?mode=manual` / Playwright `page.route()` / DB） |
| [05-ci-workflows.md](./05-ci-workflows.md) | GitHub Actions（マニュアル撮影・`.pen` プレビュー）と Secrets |
| [06-pencil-cli.md](./06-pencil-cli.md) | Pencil（pen.dev）CLI の実際の仕様と PDF 記載との差 |
| [07-corrections.md](./07-corrections.md) | 矛盾・誤りと訂正の一覧（PDF 自身の訂正 ①〜⑥ の評価 + 今回の新規指摘） |
| [08-feasibility.md](./08-feasibility.md) | 項目ごとの再現性・実現可能性の判定表 |
| [reference/](./reference/) | 訂正版コード（撮影ヘルパー、撮影スクリプト、ワークフロー 2 本） |
| [verification/](./verification/) | 検証環境一式（PDF コードの無修正写し、検証用アプリ、実行スクリプト） |

## 結論

**PDF の中心となる仕組み（Playwright による注釈付き撮影 + API モック + GitHub Actions での自動コミット）は再現できました。**
ただし、そのままでは動かない箇所と、運用で問題になる箇所があります。

| 区分 | 判定 | 要点 |
|---|---|---|
| 赤枠・番号バッジ撮影（highlight.ts） | ✅ 再現できた | ネイティブ `<dialog>` を開いた画面では注釈が写らない。訂正版で解消 |
| `page.route()` による API モック撮影 | ✅ 再現できた | クエリ付き URL にマッチしない、`networkidle` 待ちが不確実。訂正版で解消 |
| MSW の `?mode=manual` 切り替え | ✅ 再現できた（MSW v2 / v3） | 最新の MSW v3 では `onUnhandledRequest` が `onUnhandledFrame` に改名 |
| GitHub Actions（マニュアル撮影） | 🟡 静的検査済み・未実行 | セキュリティ指摘 2 件、ループ防止の考え方に誤り。訂正版は actionlint 指摘なし |
| Pencil CLI での `.pen` → PNG 書き出し | ❌ 記載のままでは動かない | コマンド構文と Secret 名が実在の CLI と違う。訂正版で修正（CLI キーが無く未実行） |
| 「Pencil は有料版が必要」 | ❓ 確認できず | CLI キーは組織の Developer Keys で発行。料金プランとの関係は未確認 |

凡例: ✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

## 検証環境（2026-12-10）

| 項目 | バージョン |
|---|---|
| OS | macOS（Darwin 27.2.0） |
| Node.js | v24.3.0（ローカル） |
| Playwright / Chromium | 1.65.2（同梱 Chromium） |
| MSW | 2.15.0（PDF が前提とする v2）/ 3.0.10（最新） |
| tsx / TypeScript | 4.23.15 / 5.9.3 |
| actionlint | 1.7.12（shellcheck 同梱の Docker イメージ） |
| pen.dev CLI | `@pen.dev/cli` 0.3.22（npm の README とパッケージ内容を静的に確認） |

再現手順は [verification/README.md](./verification/README.md) を参照してください。
