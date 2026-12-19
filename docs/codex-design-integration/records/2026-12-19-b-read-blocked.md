# 2026-12-19 段階 B: 読取の 1 回目（CX-001）は承認で止まった

## 0. 準備: npm の Codex CLI を 0.179.0 に上げた（利用者の承認: 案 b）

私（Claude）からの `npm install -g` は権限の設定で止められたので、利用者が `! npm install -g @openai/codex@0.179.0` を実行した（`codex-cli 0.179.0`）。そのあと、PATH の `codex` で CX-000 を流し直して成功した（21 秒、文書の一覧も一致）。ログ: [logs/2026-12-19-cx000-exec-4.jsonl](logs/2026-12-19-cx000-exec-4.jsonl)

## 1. CX-001 の結果: blocked

依頼書: [CX-001](../../design-requests/CX-001.md) / 結果報告: [CX-001-result.md](../../design-handoffs/CX-001-result.md) / ログ: [logs/2026-12-19-cx001-exec.jsonl](logs/2026-12-19-cx001-exec.jsonl)

| 呼び出し | 結果 |
| --- | --- |
| `get_app_state` | 成功。shogi.pen の URI が一致 |
| `read_skill`（`execute.md`） | 成功。読み取りの関数の使い方を確かめた |
| `execute`（`Get`・`Print` で構造を取る） | 取り消し: `MCP tool call cancelled: interactive approval is unavailable in exec mode` |
| `execute`（`TakeScreenshot`） | 同じ理由で取り消し |

- 所要 43 秒。入力 166,355 トークン（うちキャッシュ 146,857）、出力 1,468 トークン。
- Codex は依頼書どおり、変更の関数・`save`・`open_document` を呼ばなかった。止まった理由と、最後に成功した操作を結果報告に書いた（ルールの 8 のとおり）。

## 2. 原因

`~/.codex/config.toml` で承認なしにしてあるのは、Pencil の `comments` ツールだけ（`[mcp_servers.pencil.tools.comments] approval_mode = "approve"`）。`execute` は承認が要るので、非対話の `codex exec` では取り消される。段階 A の記録で予想していたとおり。

`execute` は読み取りにも書き込みにも使う 1 つのツールなので、「読み取りだけ承認なし」という分け方はできない。承認なしにすると、Codex は依頼書の範囲を超えて Pencil を書き換えることもできてしまう（サンドボックスは MCP には効かない）。

## 3. 選べる方法（利用者が決める）

| 方法 | 範囲 | 中身 |
| --- | --- | --- |
| 1. 呼び出しごとの上書き | その 1 回の実行だけ | `codex exec -c 'mcp_servers.pencil.tools.execute.approval_mode="approve"' ...`。設定ファイルは変えない |
| 2. 設定ファイルに書く | Codex のすべての実行 | `[mcp_servers.pencil.tools.execute] approval_mode = "approve"` を足す |
| 3. 自動の審査に任せる | その 1 回の実行だけ | `--approve-for-me`。承認の要求を自動の審査に回す。サンドボックスが `workspace-write` になる |

`--dangerously-bypass-approvals-and-sandbox` は使わない。
