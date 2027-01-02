# Codex 経由で Pencil を直す手順

機能追加にともなうデザイン変更は、原則として Codex 経由で Pencil を直す（2026-12-19 決定）。ルールの本体は [../claude-codex-design-workflow.md](../claude-codex-design-workflow.md)（以下「ルール」）。この文書は、段階 A〜C の検証（[README.md](README.md)）で確かめた、Claude が実際に行う手順です。

![依頼書、写し、実行、確認、記録の順にデザインを直す](../images/development/design-steps.png)

## 0. 前提（一度だけ確かめる）

| 項目 | 確かめ方 | 期待 |
| --- | --- | --- |
| Codex CLI | `codex --version` | `0.179.0` 以上。古い CLI ではアカウントのモデルが使えない（記録: [records/2026-12-19-a-launch.md](records/2026-12-19-a-launch.md)） |
| Pencil の接続先 | 道具の `--dry-run` の出力 | Pen.app の実行ファイルと `--app desktop`。Codex の設定が VS Code 版に書き換わっていても、道具がその実行だけ指定する（2026-12-25、CX-030 で判明） |
| モデル | `~/.codex/models_cache.json` の一覧と、実際に起動できるか | 廉価な `gpt-6.2-sol` で起動できる（2026-12-19 時点）。一覧にあっても起動できないモデルがある |

## 順番札（本番の shogi.pen を直すとき）

`design/shogi.pen` は全画面が入った 1 つのファイルで、2 つの作業が同時に直すと衝突する。2027-01-01 のマージ（`18ba04c5`）では 234 か所が衝突した。そこで、直せる作業を同時に 1 つだけにする。読み取りだけの依頼と、複製した .pen を直す依頼には要らない。

```bash
node scripts/codex/pen-lock.mjs status                  # だれが持っているか
node scripts/codex/pen-lock.mjs take "CX-NNN 通知の一覧"  # 札を取る
node scripts/codex/pen-lock.mjs release                 # 札を返す
node scripts/codex/pen-lock.mjs next-id                 # 使われていない依頼番号を予約する
```

1. **依頼書を先に書き終える。** 札を持つ時間を短くするため。
2. **デザイン用のブランチで札を取る。** `develop` の最新の shogi.pen を取り込んでいないと取れない。ほかの作業が持っていたら、依頼書や画面に関わらない実装を先に進め、あとでもう一度取る。
3. **下の 1〜3 のとおりに直す。** `--allow-production` の実行は、札がないか、`develop` の shogi.pen が進んでいると、Codex を呼ばずに止まる（終了コード 2）。Claude が Pencil で直接直すときは道具が止められないので、`status` で自分の札を確かめてから直す。
4. **デザインだけの PR を `develop` に出し、マージする。** 実装は別の PR にして、後から続ける。shogi.pen はアプリに含まれないので、先に入っても公開には影響しない。マージの前に利用者に確認するのは、ほかの PR と同じ。
5. **.pen を閉じ、札を返す。** worktree を消す前に行う。変更が `develop` に入っていないうちは返せない。直すのをやめたときは、shogi.pen を元に戻すコミットをしてから返す。

困ったとき:

- **札が返されない**: 人の札は外さない。持ち主のセッションか利用者に聞く。持ち主の worktree のフォルダーがもうないときだけ、`release --stale` で片付けられる。
- **それでも衝突した**: 手で合わせない。shogi.pen は `develop` の版を採り（`git checkout --theirs design/shogi.pen`。作業用のブランチに `develop` を取り込んでいるとき）、自分の依頼を新しい依頼番号（`-r2` など）でその上にやり直す。

札と番号の予約は、全 worktree で共有する `.git/shogi-pen/` に置く。コミットはされず、この PC の中だけで効く。

PR のラベル「順番待ち」は公開の順番のためのもので、順番札とは別（[../release.md](../release.md) の「前後関係」）。

## 1. 準備（Claude）

1. **依頼書を書く。** 番号は `pen-lock.mjs next-id` で取る（修正の `-r2` などには要らない）。[../design-requests/TEMPLATE.md](../design-requests/TEMPLATE.md) を `docs/design-requests/CX-NNN.md` に写して書く。
   - モデルはルールの作業種別で選ぶ。廉価モデルを明示し、高価格帯への切り替えは利用者の承認を得てから。
   - 変える要素の**変更前の値**を書く。Codex が照合に使い、食い違えば止まる。
   - 基準版には .pen の SHA-256 を書く（ブランチのコミットより正確）。
2. **対象の .pen を Pen.app で開いておく。** Claude の Pencil の `open_document` で開き、`get_app_state` の一覧に出ることを確かめる。開いていない URI を渡すと手前の文書を編集してしまう落とし穴がある。
3. **変更前の値を Claude 側でも読んで控える**（`execute` で `Get` だけ）。本番の shogi.pen を変えない依頼なら、shogi.pen の該当箇所も控える。
4. **同時に触らない。** Codex が動いている間、Claude は対象の .pen を Pencil で操作しない（ルールの 7）。

## 2. 実行（Claude が道具で呼ぶ）

```bash
node scripts/codex/run-design-request.mjs CX-NNN --mode read   # 読み取りだけ
node scripts/codex/run-design-request.mjs CX-NNN --mode edit   # 編集・保存（検証用の複製など）
node scripts/codex/pen-lock.mjs take "CX-NNN <目的>"   # 本番を直す前に、順番札を取る
node scripts/codex/run-design-request.mjs CX-NNN --mode edit --allow-production --snapshot-only   # 本番を直す前に、スナップショットだけ作る
git add design/snapshots/<作られたファイル> docs/design-requests/CX-NNN.md && git commit   # スナップショットと依頼書をコミット
node scripts/codex/run-design-request.mjs CX-NNN --mode edit --allow-production   # 本番の shogi.pen を直す
node scripts/codex/run-design-request.mjs CX-NNN --mode edit --dry-run   # コマンドを表示するだけ
```

道具がすること:

- 依頼書の必須項目・ID・モデルを確かめる。編集の依頼で本番の `design/shogi.pen` が対象なら、`--allow-production` がない限り止める。結果報告がすでにある ID では止める（上書きしない）。
- `codex exec -m <モデル> -s read-only -c 'mcp_servers.pencil.tools.execute.approval_mode="approve"' [-c '…save…'] --json -o docs/design-handoffs/CX-NNN-result.md` で呼ぶ。承認なしにするのは**その実行の** Pencil の `execute`（編集なら `save` も）だけで、設定ファイルは変えない。`codex exec` は非対話なので、承認の要る呼び出しは取り消される（記録: [records/2026-12-19-b-read-blocked.md](records/2026-12-19-b-read-blocked.md)）。
- 全権限やサンドボックスを外すオプション（`--dangerously-bypass-approvals-and-sandbox` など）は付けない。
- 実行の前後で `design/*.pen` の SHA-256 を比べる。
- ログ（`records/logs/<日付>-cx-nnn-exec.jsonl`・`-stderr.log`）と要約（`-summary.md`）を書く。要約には、Pencil の呼び出し（ツール・状態・URI）、使用量、**実際に使われたモデル ID**（`~/.codex/sessions` のセッションの記録から、`thread_id` で特定してモデルの項目だけ取り出す）、.pen の変化が入る。
- `--allow-production` のときは、実行の直前に本番の shogi.pen を `design/snapshots/shogi-<日付>-<依頼ID>-before.pen` に複製する（変更前のスナップショット。記事の素材）。直前のスナップショットと中身が同じなら作らずに使い回す。同じ名前があれば上書きせずに止める。スナップショットが未コミットなら、Codex を呼ばずに止める（終了コード 2）。決まりは「コミットしてから本番を直す」で、Codex は git を操作しないため、未コミットのまま呼ぶと Codex が編集前に止まる（CX-007 の 1 回目、[結果](../design-handoffs/CX-007-run1-result.md)）。そこで、`--snapshot-only` で作ってコミットしてから実行する。
- 終了コード: 0 成功、2 依頼書や引数の問題か、順番札がない、3 本番の shogi.pen が許可なく変わった、それ以外は Codex の失敗。

道具のテスト: `node --test scripts/codex/lib.test.mjs scripts/codex/pen-lock.test.mjs`

## 3. 確認（Claude）

Codex の結果報告は自己申告として読み、次を Claude が自分で確かめる。

1. **要約を読む。** Pencil の呼び出しの URI がすべて依頼書の対象か。失敗（`failed`）がないか。実際のモデル ID が指定どおりか。
2. **ファイルの変化。** 要約の「.pen ファイルの変化」が依頼どおりか（読み取りなら「なし」、編集なら対象だけ）。
3. **Pen.app の中の状態。** Claude の Pencil の `execute`（`Get` だけ）で、変えた要素を読み直す。本番の shogi.pen を変えない依頼なら、shogi.pen の該当箇所も読む（保存していない変更はファイルに出ないため）。
4. **意図しない変更がないか。** 必要なら、ノードの数・テキスト要素の内容などを前後や複製と比べる（記録: [records/2026-12-19-c-edit-save.md](records/2026-12-19-c-edit-save.md)）。
5. **結果報告の誤りを割り引く。** Codex は自分の起動元を知らず、「Claude からの起動は未確認」などと書くことがある（記録: [records/2026-12-19-b-read-done.md](records/2026-12-19-b-read-done.md)）。
6. **開いた .pen を閉じる。** 確認が済んだら、この依頼のために開いた .pen を、保存してから `close_document` で閉じ、`get_app_state` の一覧から消えたことを確かめる。失敗して中断するときも閉じる。ほかのセッションや利用者が開いたものは閉じない（[CLAUDE.md](../../CLAUDE.md) の「worktree のルール」）。

## 4. 失敗したとき

ルールの 8 に従う。

| 症状 | 原因と対処 |
| --- | --- |
| `model is not supported when using Codex with a ChatGPT account` | CLI が古いか、使えないモデル。`codex --version` を確かめる。モデルを推測で替えず、一覧と実際の起動で確かめる |
| `MCP tool call cancelled: interactive approval is unavailable in exec mode` | 承認なしにしていないツールを呼んだ。依頼の範囲で必要なツールか確かめてから、道具のモードを見直す |
| Codex が「No document is open」 | Pencil の接続先が違う（道具の `--dry-run`）か、対象を開いていない（`get_app_state`） |
| 「順番札を取っていない」「ほかの作業が持っている」で止まる | 上の「順番札」。人の札は外さない |
| 本番の shogi.pen が変わった（終了コード 3） | すぐに Pen.app の中の状態を読み、意図しない変更なら利用者に報告する。Codex に再実行させない |
| 結果報告がない・途中で止まった | ログの最後に成功した呼び出しを確かめ、反映済みの変更を読み取りで確かめてから再実行を判断する。同じ変更を再送しない |

## 5. リデザインの Issue を作るとき（案出し）

リデザインの Issue は、原則として Codex から案をもらって作る（ルールの 2）。

1. 種別「案出し」の依頼書を書く。入力には、関係する監査記録・機能仕様・ロードマップを入れる。対象は本番の `design/shogi.pen` でよい（読み取りだけ）。完了条件に、Issue に起こす形（題・問題・案・対象の画面と id・優先度・受け入れ条件・リスク・分け方）を書く。
2. `node scripts/codex/run-design-request.mjs CX-NNN --mode read` で呼ぶ。編集はさせない。
3. 要約で、.pen が変わっていないこと（「変わった: なし」）を確かめる。
4. 結果報告の案を基に Issue を作る。Issue には依頼 ID と結果報告のパスを書く。Claude が案を足したり削ったりしたら、その旨と理由を書く。どの案から進めるかは利用者が決める。

## 6. 記録

- 依頼書・結果報告・要約・ログと、変更前のスナップショット（`design/snapshots/`）をコミットする。変更前の画像は、記事を書くときにスナップショットを Pen.app で開いて撮る（全画面の画像は残さない）。ログに秘密の情報（トークン・メールアドレスなど）が入っていないことを確かめる。セッションの記録（`~/.codex/sessions`）はアカウントの識別子を含むので、リポジトリに写さない。
- 技術検証のあいだは、[README.md](README.md) の記録の表にも 1 行足す。
