# 08 人の確認

自動の検査（[03 静止画の更新](03-still-images.md)）は、画像が 250 枚を超えた今、人が全部を見ない前提で作ってあります。
この章は、人が何を見て、何を直し、何を記録に残すかを書きます。

- 人が見るのは、(1) 報告で優先度の高い画像、(2) 警告のない画像から抜き出した一部、(3) 束ねられた画像の代表、の 3 つです。
- 見たあとに直すか、誤検出として残すか、見逃しとして事例にするかを決めます。
- 経緯は、あとで記事にまとめるため、画像と生ログつきで記録に残します（手順 7）。

用語を先に説明します。

- 報告: 撮影が書く `frontend/scripts/guide/annotation-report.json`。画像ごとの検査の指摘と優先度が入っている。
- 束ね: 内容定義が同じなのに同じ範囲だけが変わった画像を、PR の概要で 1 つにまとめて代表 1 枚だけ見せる仕組み。
- adjust（手動調整）: 注釈の丸数字の位置と赤枠の余白を手で決める指定。

![人が見る 3 種類の画像と、見た後の 3 つの扱い](../images/guide-playbook/review.png)

## 手順 1. 報告を読む

撮影の最後に出る一覧を読みます（形は [03 の手順 10](03-still-images.md#手順-10-報告を読む)）。

```text
要確認: 6/253 枚（エラー 0 件・警告 0 件・推奨 7 件）
  check-warning  優先度 6
    推奨: 番号 1 の対象は背景色か文字色が赤系で、赤枠が見分けにくいかもしれません（low-contrast）
```

（`docs/guide-automation/verification/records/logs/2026-12-17-king-gyoku-recapture.log` から）

読み方は次のとおりです。

1. `エラー` があれば、撮影は失敗で終わっています。先にそれを直します（`エラー <id>:` の行に理由が出ます）。
2. `警告` は、人が必ず画像を開いて確かめます。
3. `推奨` は、優先度の高い順に上位だけ確かめます。直すほどでなければ残します。
4. 優先度は「検査の重さ × 段階の係数（エラー 100・警告 10・推奨 1）」の合計です。たとえば重さ 9 の `target-mismatch` の警告 1 件は 90 です。

報告の JSON は、画像の id ごとに次の形です（`annotation-report.ts` の `ReportEntry`）。

| 項目 | 意味 |
| --- | --- |
| `definition` | 画像に効く内容定義のハッシュ。説明文（`caption`）と代替テキスト（`alt`）は含まない |
| `inputFingerprint` | 入力の指紋。同じなら撮り直さない（[07 CI と自動更新](07-ci.md)） |
| `findings` | 検査の指摘。`check`（検査の id）・`level`・`label`（丸数字の番号）・`message` |
| `priority` | 優先度 |

検査の id の一覧は [03 の手順 10](03-still-images.md#検査の層と各検査の-id) にあります。

PR では、`Update Guide` が同じ内容をジョブの概要に Markdown で出します（`npm run guide:summary`。読むだけで、撮り直しもコミットもしません）。上位 20 枚（`SUMMARY_TOP`）を表にし、残りは件数だけ書きます。内容定義が変わった・増えた画像は、画素の差が小さくても載せます。

期待する結果: 要確認の画像が、段階と優先度の順に並んで見える。

うまくいかないとき: 概要の画像が表示されないときは、リポジトリが非公開で、サムネイルの URL が読めない可能性があります（`frontend/scripts/guide/README.md` の「ジョブの概要（PR）」）。報告が空に見えるときは [ハマりどころ 34](../guide-automation/05-pitfalls.md#p34) のように、画像が「同じ」と判定されていないかを疑います。

## 手順 2. 抜き出しの画像を確かめる

警告のない画像にも見逃しがあるかもしれません。そこで、警告（エラーと警告）のない画像から一部を無作為に選び、人が見ます（検査の層 6）。

- 枚数は `max(5, 1 割を切り上げ)`。画像が 5 枚より少なければ全部です（`checks/sampling.ts` の `sampleCount`。`SAMPLE_MIN` は 5、`SAMPLE_RATIO` は 0.1）。
- 選び方は、画像の id を並べ替えたうえで、種（文字列）から作った乱数で並べ替え、先頭から取ります。**同じ種なら同じ画像**です。
- CI では、種はコミットの SHA です。手元で同じ画像を見たいときは `guide:summary` に `--seed <種>` を渡します。

```bash
docker-compose --profile guide run --rm guide sh -c "npm run guide:summary -- --seed demo"
```

`--base`（比べる向き先の報告）・`--changed`・`--image-base` を省くと、比べる報告は空、画像のサムネイルは出さずに id だけを出します。

見た画像は、次の 5 つの分類のどれかとして記録します（`docs/guide-automation/verification/README.md` の「人が確かめる範囲と分類」）。

| 分類 | 意味 |
| --- | --- |
| 自動で問題なし | 要確認に載らず、人が見ても問題がない |
| 検知して手で直した | 要確認に載り、`adjust` などで直した |
| 誤検出 | 要確認に載ったが、人が見ると問題がない |
| 見逃し | 要確認に載らなかったが、人が見ると問題がある |
| 推奨のまま残す | 推奨に載ったが、直すほどではない |

警告のない画像全体の見逃しの数は、「抜き出しで見つかった見逃しの数 ÷ 抜き出した枚数 × 警告のない画像の枚数」で推定します。

期待する結果: 抜き出した画像ごとに、上の分類のどれかを決められる。

## 手順 3. adjust を入れる・直す

自動の配置で直しきれない注釈だけ、`frontend/src/guide/content.ts` の `marks(...)` の 3 つ目（戦法は `frontend/src/guide/tactics/content.ts` の `tacticMarks` の 4 つ目）に `adjust` を書きます。最後の手段です。

1. 候補を見る。注釈ごとに候補の画像を書き出します。

   ```bash
   docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --only <id> --candidates"
   ```

   期待する出力: `候補の画像: <candidates/ の絶対パス><id>-<番号>.png`（置き場所は `frontend/scripts/guide/candidates/`。コミットしない）。画像には、丸数字の 8 つの置き場所（置けない場所は灰色）、今の位置、今の余白が描かれています。

2. 画像で選んだ値を `adjust` に 1 行書く。

   ```ts
   [button('投了'), '負けを認めて終局する', { badge: 'bottom', pad: { left: 2 } }]
   ```

   `badge` は `top-left` `top-right` `bottom-left` `bottom-right` `top` `bottom` `left` `right` のどれか。`pad` は -5〜24 の整数（px）で、書いた辺だけ上書きします。値は推測で決めず、候補の画像で選びます。

3. 撮り直して確かめる。

   ```bash
   docker-compose --profile guide run --rm guide sh -c "npm run guide:capture -- --only <id>"
   ```

調整は座標ではなく、対象の要素からの相対の指定です。撮り直しても元に戻りません。調整した結果も、自動の配置と同じ検査を受けます。ほかの枠にかかる `badge` や、隣の枠と 2px 未満になる `pad` は、置ける位置の名前を添えてエラーになります。

### annotation-adjust.lock.json（調整の記録）

`frontend/scripts/guide/annotation-adjust.lock.json` は、調整を入れたときの対象の要素の大きさを、撮影が自動で記録するファイルです。画像の id → 番号 → `{ adjust, width, height }` の形です（`annotation-adjust.ts` の `AdjustLock`）。今は調整が 1 つもないので、中身は `{}` です。

- **手で編集しません**。撮影が書きます。コミットはします。
- 後で要素の大きさが 8px（`ADJUST_SIZE_TOLERANCE`）を超えて変わると、調整は当てたまま「要確認」（`adjust-stale`）に見直しを促す文が出ます。
  `番号 N の adjust は、要素の大きさが W×H のときに入れたものです（今は W×H）。見直して問題なければ --only <id> --accept で記録し直してください`
- 見直して問題なければ、記録し直します。

  ```bash
  docker-compose --profile guide run --rm guide sh -c "npm run guide:capture -- --only <id> --accept"
  ```

- 調整を外しても同じ配置になるときは、`adjust-unneeded`（「番号 N の adjust は不要です（自動の配置と同じ結果になります）。消してください」）が出ます。その adjust を消します。
- `--candidates` と `--accept` は `--only <id>` と一緒に指定します。付けないと `--candidates と --accept は --only <id> と一緒に指定してください` と出て止まります（`capture.ts`）。

期待する結果: 撮り直したあと、その画像の `adjust-*` の指摘が消える。

うまくいかないとき: 隣り合う注釈が重なる場合は [ハマりどころ 32](../guide-automation/05-pitfalls.md#p32)。長い一覧の中の注釈がずれる場合は [ハマりどころ 19](../guide-automation/05-pitfalls.md#p19)。

## 手順 4. 束ねられた画像の代表を確かめる

画面の実装を変えると、何十枚もの画像が同じ範囲で変わります。検査 `changed-without-definition`（内容定義は同じなのに画像が 2% を超えて変わった）が、変わった範囲の印（`group`）つきで指摘します。

PR の概要は、同じ印の指摘だけを理由に持つ画像が 3 枚以上（`GROUP_MIN`）あれば、1 つの束にして、代表 1 枚と枚数を出します。

| 代表 | 枚数 | 変わった範囲 | 残り |
| --- | --- | --- | --- |
| `aigakari-01` | 33 枚 | x 0〜480・y 113〜563 | 残り 32 枚（折りたたみ） |

（`docs/guide-automation/verification/records/logs/2026-12-16-change-bundles-summary.md` から）

- 変わった範囲は、画面（1440×900）を横 12 × 縦 8 の升目に分け、変わった画素が 20 を超えた升目の組の外枠です（`region.ts`）。
- 代表の画像で、変わった範囲が意図どおりかを確かめます。意図どおりなら、束の残りも同じ変化なので、全部を見る必要はありません。
- ほかの理由（赤枠が見分けにくいなど）も持つ画像と、2 枚以下の束は、1 枚ずつ並びます。
- 実際の例では、74 枚の要確認が、束の代表 4 枚と 1 枚ずつの 8 枚、合わせて 12 枚になりました（`docs/guide-automation/verification/records/2026-12-16-change-bundles.md`）。

期待する結果: 束の代表 1 枚を開き、変わった範囲が、直した画面の部分と一致している。

## 手順 5. 画像を目で確かめる

画像は PNG です。開いて、次の点を 1 枚ずつ確かめます（`.claude/skills/generate-manual/SKILL.md` の「確認項目」）。

- 赤枠が意図した要素を囲んでいる。
- 丸数字が重なったり、切れたり、文字にかかったりしていない。
- ダイアログを開いた画面でも注釈が写っている。
- 説明の文言と画像内の文言が一致している。

方法は次のとおりです。

1. ファイルを開く（`frontend/public/guide/images/<id>.png`）。
2. アプリの「遊び方」ダイアログで見る（`docker-compose up -d` のあと `http://localhost:8080`）。
3. 変更の前後を比べるときは、前の版を取り出して並べる。

   ```bash
   git show HEAD:frontend/public/guide/images/<id>.png > <作業用のフォルダ>/<id>-before.png
   ```

4. 小さな変更（字の点 1 つなど）は、画像を拡大して見る。記録には拡大した画像を残します（例: `docs/guide-automation/verification/records/images/2026-12-17-king-gyoku-zoom.png`）。

動画は、キーフレーム（動画が変わったかを判定するための要所の画面。`frontend/scripts/guide/keyframes/<id>/01.png` など）を開くか、動画から 1 枚を切り出して見ます。字幕の開始時刻は `<id>.ja.vtt` で分かります。

```bash
ffmpeg -ss <秒> -i <id>.mp4 -frames:v 1 out.png
```

動画の確認項目は [05 動画の作成](05-video.md) にあります。

期待する結果: 見た画像ごとに、問題なしか、直す点かを言える。

## 手順 6. 見逃しを事例にして検査に取り込む

人が見逃しを見つけたら、直す前に事例として記録し、再現するテストを先に書きます（Issue #48）。手順の本体は `docs/guide-automation/verification/cases/README.md` です。流れだけ書きます。

1. 事例のひな形（見つけた日・画像・何が問題か・見逃した理由・どの層で捕まえるべきか）で、`cases/README.md` の「事例の一覧」に書く。
2. 再現するテストを `frontend/scripts/guide/checks/cases.test.ts` に先に書く。測定値は `checks/fixtures.ts` の `makeContext` と `target` で作る。
3. 失敗を確かめる。

   ```bash
   docker-compose exec -T frontend npx vitest run scripts/guide/checks
   ```

4. 検査を足すか直し、`checks/index.ts` の `CHECKS` に登録する。誤検出が多ければ `LEVEL_OVERRIDES` で段階を下げる。
5. 今ある全画像で撮り直し（`guide:capture -- --all`）、誤検出の件数を事例に書く。

期待する結果: 事例のテストが、足した検査で通る。

## 手順 7. 記録を残す

検証や試行錯誤の経緯は、あとで Zenn の記事にまとめるため、**結果だけでなく、途中の判断・誤り・数字も、画像と生ログつきで時系列で**残します。自分の誤りや方針を変えた理由も消しません。

置き場所は次のとおりです。

| 何を | どこへ |
| --- | --- |
| 記録の本文 | `docs/guide-automation/verification/records/<日付>-<名前>.md`（例: `2026-12-17-king-gyoku.md`） |
| 画像 | `docs/guide-automation/verification/records/images/<日付>-<名前>-<内容>.png`（例: `2026-12-17-king-gyoku-zoom.png`） |
| 生ログ | `docs/guide-automation/verification/records/logs/<日付>-<名前>-<内容>.log`（例: `2026-12-17-king-gyoku-recapture.log`） |
| 要点と画像 | 段階ごとに該当の Issue にコメントする |

1. 記録の本文を書く。見出しの例（`2026-12-17-king-gyoku.md` と `2026-12-16-issue72.md` から）: 「きっかけ」「変えたもの」「見落とし」「原因」「対策」「わかったこと」。試した回ごとに、ログの名前・結果・見つけたもの・直したことを表にします。
2. 撮影ログは**加工せずに全文**を `logs/` に保存する。Docker の出力をファイルに残すには、`tee` を使います。

   ```bash
   docker-compose --profile guide run --rm -T guide sh -c "npm ci && npm run guide:capture -- --all" 2>&1 | tee docs/guide-automation/verification/records/logs/<日付>-<名前>-capture.log
   ```

3. 直す前と直した後の画像を、並べて `records/images/` に置く。リポジトリ上の画像を載せるときは、コミットの SHA に固定した URL にする（最新の版を指すと、あとで画像が変わって記録が崩れるため）。

   ```text
   https://github.com/takashi-otomo/simple_shogi/raw/<コミットの SHA>/frontend/public/guide/images/<id>.png
   ```

   記録の本文では、`<img src="…" width="360" alt="<id>">` の形で表に並べます（`records/2026-12-15-batch1.md` の例）。
4. 記録の画像・ログは、記録の本文と同じコミットに入れる。

期待する結果: 記録の本文を開くだけで、何を試し、何を間違え、何を直したかが、画像と数字つきで追える。

うまくいかないとき: 記録に「検査が見逃した」例があるときは、手順 6 の事例にも書き、記録の本文からリンクします。

## 関連

- 静止画の更新と検査の一覧: [03 静止画の更新](03-still-images.md)
- 検証の全体（計測の項目・性能の基準）: `docs/guide-automation/verification/README.md`
- 見逃しの事例: `docs/guide-automation/verification/cases/README.md`
- これまでの記録: `docs/guide-automation/verification/records/`
