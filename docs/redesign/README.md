# 対局画面まわりのリデザイン（2026-12-19〜20）の記録

対局画面まわりの見た目・配置・導線を、機能を変えずに見直した作業の記録です。Codex が Pencil でデザインを直し、Claude がそれを React に実装する分担で行った、最初のリデザインです。

- 親の Issue: #102（子: #98・#99・#100・#101）
- PR: #103（案出し）、#104・#106・#107・#108（実装）、#105（監査の対応状況）
- 期間: 2026-12-19（案出し・#98・#99 のデザイン）〜 2026-12-20（#106〜#108 のマージ）

## 結果の要約

| Issue | 内容 | Codex の依頼 | PR |
|---|---|---|---|
| #98 | 対局前の案内を直し、開始ダイアログの設定を 2 組にまとめる | CX-006 | #104 |
| #99 | 盤を中央に大きく置き、盤の上下の帯に対局者・時計・持ち駒をまとめる | CX-007・CX-008・CX-009 | #106 |
| #100 | 対局履歴を右の列で読みやすくし、「再生」「削除」を文字で示す | CX-010 | #107 |
| #101 | 再生を対局と同じ配置にし、前後の移動を盤のすぐ下にまとめる | CX-011 | #108 |

- レイアウト監査（[layout-audit-2026-12-19.md](../layout-audit-2026-12-19.md)）の 11 項目のうち 9 項目が対応済みになりました。残りは L07（文字の読みやすさ）と L08（ダークモード）で、どちらも測定が必要です。
- 最後の時点の確認: E2E 609 件（3 ブラウザ）、単体テスト 3,320 件、ガイドの画像 259 枚・動画 4 本の作り直し、CI すべて通過。

## 目次

| 文書 | 内容 |
|---|---|
| [01-plan-and-roles.md](01-plan-and-roles.md) | 当初の計画（Codex の案出し CX-005）と、Claude・Codex・Pencil・利用者の役割分担 |
| [02-timeline.md](02-timeline.md) | 案出しからマージまでの時系列。各依頼の所要時間と結果 |
| [03-findings.md](03-findings.md) | 進めてわかった事実と、直した内容、その動機 |
| [04-before-after.md](04-before-after.md) | 変更前と変更後の比較画像（Pencil のデザイン、アプリの画面、ガイドの動画） |

## 元の資料の場所

| 種類 | 場所 |
|---|---|
| Codex への依頼書 | [docs/design-requests/CX-005〜CX-011.md](../design-requests/) |
| Codex の結果報告 | [docs/design-handoffs/CX-005〜CX-011-result.md](../design-handoffs/)、画像は `docs/design-handoffs/images/CX-007〜011/` |
| Codex の実行の生ログと要約 | [docs/codex-design-integration/records/logs/](../codex-design-integration/records/logs/)（`2026-12-19-cx-0NN-*`） |
| 変更前のデザイン（.pen の複製） | `design/snapshots/shogi-2026-12-19-CX-0NN-before.pen` |
| ガイドの作り直しのログ | `docs/guide-automation/verification/records/logs/2026-12-19-redesign*` |
| 呼び出しの手順とルール | [docs/codex-design-integration/procedure.md](../codex-design-integration/procedure.md)、[docs/claude-codex-design-workflow.md](../claude-codex-design-workflow.md) |
