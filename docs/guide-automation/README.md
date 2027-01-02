# 遊び方ガイドの自動生成

> **手順書は [docs/guide-playbook/](../guide-playbook/README.md) にあります（2026-12-17）。** この文書は、書いた当時の設計と経緯の記録です。いまの手順と値は手順書を見てください。

このアプリの「遊び方」ガイドは、1 つの内容定義から次の 3 つを自動で作ります。

| 成果物 | 場所 |
|---|---|
| アプリ内の「遊び方」ダイアログ | ヘッダー右端の「遊び方」ボタン |
| Markdown のマニュアル | [`docs/manual/README.md`](../manual/README.md) |
| 赤枠と丸数字の注釈付きスクリーンショット | `frontend/public/guide/images/*.png` |

リリースブランチに push するか、PR にラベル「撮り直し」を付けると、GitHub Actions がスクリーンショットを撮り直し、マニュアルを作り直して、同じブランチにコミットします（2027-01-02 までは PR ごとに撮っていました。[いまの決まり](../release.md#ガイドの撮り直し)）。説明文の更新は、Claude Code の Skill `generate-manual` に任せられます。

このフォルダは、その仕組みを別のプロジェクトで再現できるように説明したものです。

## 読む順番

| ファイル | 内容 | こんなときに |
|---|---|---|
| [01-architecture.md](01-architecture.md) | 全体の構成、データの流れ、使っている技術、設計の判断 | まず全体像をつかみたい |
| [02-how-it-works.md](02-how-it-works.md) | 内容定義・撮影用シナリオ・撮影・注釈・差分判定・Markdown 生成・CI の処理を順に解説 | 中身の動きを知りたい |
| [03-setup-step-by-step.md](03-setup-step-by-step.md) | 新しいプロジェクトに導入する手順（ステップごとの確認方法つき） | 自分のプロジェクトで再現したい |
| [04-operations.md](04-operations.md) | 画面を変えたときの更新手順、CI で起きること、所要時間 | 日々の運用で使う |
| [05-pitfalls.md](05-pitfalls.md) | 実際に起きた問題と、その原因・対処 | うまく動かないとき、導入前の下調べ |
| [06-improvements.md](06-improvements.md) | さらに速く・安定させるための工夫 | 改善したい |
| [07-when-to-use.md](07-when-to-use.md) | 向いている場面・向いていない場面、段階的な導入 | 導入するか決めたい |

## 30 秒でわかる仕組み

1. **内容定義**（`frontend/src/guide/content.ts`）に、セクション・手順・説明文・撮影する画面・注釈を TypeScript で書く。
2. **撮影用シナリオ**（`frontend/src/guide/scenarios.ts`）で、撮りたい局面を URL の `?scenario=<名前>` から再現する。本番のビルドでは無効にしている。
3. **撮影**（`frontend/scripts/guide/capture.ts`）では、Playwright がシナリオを開き、内容定義に書いた操作を実行し、注釈を重ねて PNG に保存する。前の画像との差がわずかなら、前の画像を残す。
4. **Markdown 生成**（`frontend/scripts/guide/generate-markdown.ts`）で、同じ内容定義から `docs/manual/README.md` を書き出す。
5. **CI**（`.github/workflows/update-guide.yml`）では、リリースブランチと、ラベル「撮り直し」の付いた PR で 3 と 4 を実行し、差分を bot がコミットする。そのコミットで CI が 2 重に動かないようにしてある。

## 関連するファイル

- 内容定義とアプリ内表示: `frontend/src/guide/`
- 撮影と Markdown 生成: `frontend/scripts/guide/`（仕組みの短い説明は `frontend/scripts/guide/README.md`）
- 手元の実行環境: `docker-compose.yml` の `guide` サービス
- CI: `.github/workflows/update-guide.yml`、`.github/workflows/ci.yml`
- Skill: `.claude/skills/generate-manual/SKILL.md`
