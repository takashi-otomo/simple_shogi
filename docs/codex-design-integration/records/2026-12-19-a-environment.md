# 2026-12-19 段階 A: 環境と Pencil の接続先の確認

## 確かめたこと（読み取りだけ。設定は変えていない）

| 項目 | Claude（Claude Code） | Codex（Codex CLI） |
| --- | --- | --- |
| 実行ファイル | — | `codex-cli 0.154.0`（`/Users/takashi/.nodebrew/current/bin/codex`） |
| Pencil の MCP | `/Applications/Pen.app/.../mcp-server-darwin-arm64 --app desktop --agent claudeCodeCLI` | `~/.pencil/mcp/visual_studio_code/out/mcp-server-darwin-arm64 --app visual_studio_code --agent codexCLI` |
| 接続先のアプリ | Pen.app（デスクトップ版） | VS Code の Pencil 拡張 |

`codex exec --help` で、モデルの指定（`-m, --model`）・サンドボックス（`-s`）・作業ディレクトリ（`-C`）・最終応答の出力先（`-o`）・JSON 出力（`--json`）があることを確かめた。

## 分かったこと

- shogi.pen は Pen.app（デスクトップ版）で開いている。Codex の Pencil 接続は VS Code 版を向いているので、Codex からは「開いている文書がない」と見える。監査（[../../layout-audit-2026-12-19.md](../../layout-audit-2026-12-19.md)）で Codex の Pencil MCP が「No document is open」を返したのは、これが原因と考えられる（仮説。段階 A で設定を揃えて確かめる）。
- 揃え方の候補は 2 つ。
  1. Codex の設定で、Pencil の MCP を Pen.app の実行ファイル・`--app desktop` に変える（`--agent codexCLI` は残す）。
  2. shogi.pen を VS Code の Pencil 拡張で開いて作業する。
  - 1 は Claude と同じ画面を見られるので、結果を Claude 側で再取得して確かめやすい。ただし、利用者の Codex の設定を変えるので、承認が要る。

## 次にやること

1. 揃え方を利用者に決めてもらう（設定の変更は承認後）。
2. 廉価モデルの実 ID を確かめ、`codex exec` でルールと依頼書を読ませる起動の試験を行う（段階 A の残り）。
