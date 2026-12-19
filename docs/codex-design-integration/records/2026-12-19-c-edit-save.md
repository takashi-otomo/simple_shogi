# 2026-12-19 段階 C: 検証用の複製を Codex が編集・保存した（CX-002）

## 準備（Claude）

1. `design/shogi.pen` を `design/codex-trial.pen` に複製した（SHA-256 が同じ `c9257fe8…5b58` になることを確認）。複製はコミットしないよう、リポジトリ直下の `.gitignore` に入れた。
2. Claude の Pencil の `open_document` で複製を Pen.app に開き、`get_app_state` で一覧に出て手前の文書になったことを確かめた。存在しない URI や開いていない文書を渡すと手前の文書を編集してしまう落とし穴があるため、先に開いておく。
3. 変更の前に、両方の文書の `v8IF7`（カテゴリー 5 の見出し）が `5. 遊び方ガイド・テーマ` であることを控えた。
4. Codex が動いている間、Claude は Pencil を操作しなかった。

## 実行（依頼書 [CX-002](../../design-requests/CX-002.md)）

その実行だけ `execute` と `save` を承認なしにした。

```bash
codex exec -m gpt-6.2-sol -s read-only \
  -c 'mcp_servers.pencil.tools.execute.approval_mode="approve"' \
  -c 'mcp_servers.pencil.tools.save.approval_mode="approve"' \
  -C /Users/takashi/claude/simple_shogi --json \
  -o docs/design-handoffs/CX-002-result.md "…"
```

- 所要 40 秒、終了コード 0。入力 210,766 トークン（うちキャッシュ 190,089）、出力 1,313 トークン。モデルはセッションの記録で `gpt-6.2-sol`（13 回）。
- ログ: [logs/2026-12-19-cx002-exec.jsonl](logs/2026-12-19-cx002-exec.jsonl)、結果報告: [CX-002-result.md](../../design-handoffs/CX-002-result.md)

| 順 | Codex の呼び出し | 対象 URI | 結果 |
| --- | --- | --- | --- |
| 1 | `get_app_state` | — | 複製が開いていることを確認 |
| 2 | `shasum`（読み取り） | — | 複製のハッシュが依頼書の基準版と一致 |
| 3 | `execute`（`Get`） | codex-trial.pen | 変更の前の文言を読む |
| 4 | `execute`（`Get` で種類・名前・文言を照合してから `Update`） | codex-trial.pen | 文言を変える。照合が合わなければ例外で止める書き方だった |
| 5 | `save` | codex-trial.pen | `Saved the document.` |
| 6 | `execute`（`Get`） | codex-trial.pen | 保存の後に読み直して一致 |

## Claude 側で確かめたこと

| 項目 | 結果 |
| --- | --- |
| 複製のファイル | SHA-256 が `7795b3fe…ea67` に変わり、19 バイト増えた（全角の追加分）。更新時刻 18:45 |
| 複製の `v8IF7`（Claude の Pencil で読み直し） | `5. 遊び方ガイド・テーマ（CX-002 検証）` |
| 本番 shogi.pen のファイル | SHA-256 は `c9257fe8…5b58` のまま。更新時刻 17:40 のまま。`git diff` なし |
| 本番 shogi.pen の `v8IF7`（Pen.app の中の状態） | `5. 遊び方ガイド・テーマ` のまま |
| 意図しない変更がないか | 両方の文書で、ノード 1,049・テキスト要素 256 が同じ。全テキストを並べた長さの差が 11 文字で、追加した「（CX-002 検証）」の長さと一致 |
| ほかの .pen（tsdl・sdui・visona） | 更新時刻が今回の実行より前のまま |

## 段階 C の結果

完成基準（変更が保存され、Claude 側で同じ変更が見える。本番の shogi.pen は変わっていない）を満たした。

## 分かったこと（段階 D の手順に入れる）

- 承認なしにするのは `execute` と `save` の 2 つで足りた。読み取りだけの依頼なら `execute` だけ。
- Codex は依頼書の「照合してから変える」「保存の後に読み直す」を守った。依頼書に変更前の値を書いておくと、Codex が照合に使える。
- 保存の確認は、Codex の自己申告に加えて、Claude がファイルのハッシュと Pencil の再取得の両方で行う。本番のファイルは、ハッシュに加えて Pen.app の中の状態も読む（保存していない変更はファイルに出ないため）。
- 複製の `codex-trial.pen` は Pen.app に開いたまま。段階 D の通し試験でも使う。
