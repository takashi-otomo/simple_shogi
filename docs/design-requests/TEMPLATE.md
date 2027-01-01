# デザイン依頼 CX-NNN

<!--
Codex にデザイン作業を頼むときの依頼書のテンプレート。
- このファイルを docs/design-requests/CX-NNN.md に写して書く。ID は未使用の連番。修正の依頼は CX-NNN-r2 など新しい ID にする（結果報告を上書きしない）。
- 項目名（「- 種別：」など）は変えない。scripts/codex/run-design-request.mjs が必須項目を確かめる。
- 手順: docs/codex-design-integration/procedure.md、ルール: docs/claude-codex-design-workflow.md
- このコメントは消してよい。
-->

- 種別：接続検証／診断／案出し／新規設計／設計修正／実装レビュー のどれか（リデザインの Issue を作るときは「案出し」）
- モデル：`gpt-6.2-sol`。選定理由（ルールの「使用モデルと費用のルール」の作業種別）。高価格帯にするときは利用者の承認の記録
- 目的：利用者のどの問題を解決するか、どの機能追加のための変更か
- 入力：`docs/claude-codex-design-workflow.md`（ルール）、`.claude/skills/ui-patterns/SKILL.md`（動きと振る舞い。選んだものと数値は「変更内容」に書く）、機能仕様・関連 Issue・前回の結果報告のパス
- 対象：`file:///Users/takashi/claude/simple_shogi/design/<ファイル>.pen`、ページ、フレームの名前と id
- 基準版：対象の .pen の SHA-256（`shasum -a 256 design/<ファイル>.pen`）と確認した日時。必要ならコミット
- 作業場所：`/Users/takashi/claude/simple_shogi`（Codex は git の操作をしない）
- 編集可能：変えてよい .pen のフレーム・要素（id で）と、書いてよい出力先（`docs/design-specs/CX-NNN.md`、`docs/design-evidence/CX-NNN/` など）。読み取りの依頼では「なし」
- 編集不可：上以外のすべての要素・.pen・ファイル。ソースコード。`open_document`・`close_document`
- 保持する機能：時計・持ち駒・棋譜など、変えてはいけない既存の表示と振る舞い
- 対象状態：対局前／対局中／王手／終局 など
- 対象サイズ：幅・高さ、ライト／ダーク
- 変更内容：何をどう変えるか。変える要素の**変更前の値**も書く（Codex が照合に使う）。新しい画面を足すときは、置くページ・段の見出し・x・y（ルールの「`design/shogi.pen` の並べ方」）
- 成果物：保存した .pen、仕様書、確認用画像、結果報告（最終応答。`-o` が `docs/design-handoffs/CX-NNN-result.md` に書く）
- 完了条件：結果報告の最初の行に結果状態（`ready_for_implementation`／`review_complete`／`needs_revision`／`blocked`）。そのあとに書く見出しの番号付きの一覧。少なくとも、照合した URI、変更前の値、実行した変更、保存の結果、保存の後に読み直した値、呼んだツール（ツール名・URI・目的）、うまくいかなかった点
- 手順の決まり：`execute` と `save` には対象の URI を必ず明示する。変える前に変更前の値を照合し、合わなければ止める。終了コード 0 は保存の成功を意味しないので、保存の後に読み直す
- 既知の未決事項：仕様・権限・接続などで決まっていないこと
