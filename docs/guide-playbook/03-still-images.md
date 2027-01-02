# 03 静止画の更新

画面を変えたあとに、遊び方ガイドの静止画（赤枠と丸数字の付いたスクリーンショット）を作り直す手順です。
`.claude/skills/generate-manual/SKILL.md`（Skill `generate-manual`）の流れに沿っています。

- 前提: [02 環境の準備](02-setup.md) が済んでいること（`docker-compose up -d` で frontend が動いている）。
- 全体像: [01 全体像](01-overview.md)
- 撮ったあとの人の確認: [08 人の確認](08-review.md)
- 症状から引く: [09 トラブルシューティング](09-troubleshooting.md)

用語を先に説明します。

- 内容定義: ガイドの文章・撮影の条件・注釈の対象をまとめて書いたもの。`frontend/src/guide/content.ts` の `GUIDE`（型は `frontend/src/guide/types.ts`）。
- シナリオ: 撮影の前にアプリを特定の局面・画面の状態にする仕掛け。`frontend/src/guide/scenarios.ts`。
- 注釈: 画像に重ねる赤枠と丸数字。内容定義では `highlights` と書く。
- 指紋: 撮影の入力（画面のコード・定義・局面）から作るハッシュ値。前回と同じなら撮り直さない（[07 CI と自動更新](07-ci.md)）。

![静止画の直し方。変わった所を調べ、内容を直し、テスト、撮影、画像の選択、確認へ進む](../images/guide-playbook/still-steps.png)

## 手順 1. 変わった画面を把握する

画面の文言・ボタン・配置・操作を変えたあと、ガイドに影響する差分を確かめます。

```bash
git diff main...HEAD -- frontend/src
```

説明は実装に合わせます。ガイドに合わせてアプリを変えることはしません。確認する場所は次のとおりです。

| 確認する場所 | 分かること |
| --- | --- |
| `frontend/src/App.tsx` | 画面の組み立て、ダイアログを出す条件、キー操作 |
| `frontend/src/components/` | 表示される文言、アクセシブル名（`aria-label`） |
| `frontend/src/domain/` | 将棋のルール（反則、成り、詰み、千日手など） |
| `docs/feature-spec.md` | 機能仕様。実装と食い違うときは実装を正とし、食い違いを報告する |

期待する結果: 変わった文言・ボタン名の一覧が手元にできる。

うまくいかないとき: 差分が大きすぎて把握できないときは、先に画面の変更を 1 つのタスクに分けます（CLAUDE.md の「1 タスクごとに実施」）。

## 手順 2. 内容定義（content.ts）を更新する

`frontend/src/guide/content.ts` を開き、変わった画面に対応する `steps` の `shot` を直します。

画像 1 枚は `GuideShot`（`types.ts`）で、次の項目を持ちます。

| 項目 | 意味 |
| --- | --- |
| `id` | 画像のファイル名（拡張子なし）。`frontend/public/guide/images/<id>.png` になる。重複させない |
| `scenario` | 撮影前に再現する画面の状態（シナリオの名前） |
| `actions` | シナリオのあとに行う操作（任意）。`{ type: 'click', target }` か `{ type: 'press', key }` |
| `highlights` | 注釈の並び |
| `alt` | 画像の代替テキスト |

守ることは次のとおりです。

- 画面の文言（ボタン名・見出し・メッセージ）は、実装と一字一句そろえる。
- 利用者向けの平易な日本語で書き、「モーダル」「トースト」などの開発用語は使わない。
- 画像 1 枚あたりの注釈は 1〜3 個が目安。

### 注釈の書き方（marks）

`content.ts` の `marks(...)` は、書いた順に 1 から丸数字を振ります。1 つの注釈は `[対象, 説明, 調整]` の組で、3 つ目の調整は省けます。

```ts
marks(
  [css('[role="dialog"] [data-kind="primary"]'), '対局を始める'],
  [button('キャンセル'), 'ダイアログを閉じて、まだ始めない']
)
```

- `target`（対象）は `GuideTarget`（`types.ts`）。`{ role, name }`（Playwright の `getByRole`）を優先し、指定できないときだけ `{ css }` を使う。`content.ts` には補助関数 `button(name)`・`region(name)`・`css(selector)` がある。
- 盤のマスや持ち駒を指すときは、`frontend/src/guide/targets.ts` の `cell('７六', '歩')` と `hand('先手', '角')` を使う。2 つ目の駒の名前は `expect`（撮影時の検査 `target-mismatch` が、対象の名前にその文字が含まれるかを確かめる）になるので、必ず書く。戦法ガイドの書き方は [04 戦法のガイド](04-tactics.md) を参照してください。
- `label` は 1 から順に振り、`caption`（説明）と画像の丸数字を対応させる。

### 手動調整（adjust）

`adjust` は、自動の配置で直しきれないときだけ書く最後の手段です。値は `GuideAnnotationAdjust`（`types.ts`）で、`badge`（丸数字の置き場所）と `pad`（赤枠の余白）を持ちます。

```ts
marks(
  [button('待った'), '直前の 1 手を取り消す'],
  [button('投了'), '負けを認めて終局する', { badge: 'bottom', pad: { left: 2 } }]
)
```

| 項目 | 意味 |
| --- | --- |
| `badge` | `top-left` `top-right` `bottom-left` `bottom-right` `top` `bottom` `left` `right` のどれか |
| `pad` | 赤枠の余白（px、-5〜24 の整数）。`top` `right` `bottom` `left` のうち書いた辺だけ上書きする |

書き方の手順と記録の扱いは [08 人の確認](08-review.md#手順-3-adjust-を入れる直す) にあります。

期待する結果: `content.ts` の型エラーがない。

```bash
docker-compose exec -T frontend npm run type-check
```

うまくいかないとき: 注釈の対象が画面外・欄の外にあって写らないときは [ハマりどころ 9](../guide-automation/05-pitfalls.md#p9)。ダイアログと背後で同じ名前の要素があるときは [ハマりどころ 16](../guide-automation/05-pitfalls.md#p16)・[21](../guide-automation/05-pitfalls.md#p21)。隣り合う要素の注釈が重なるときは [ハマりどころ 32](../guide-automation/05-pitfalls.md#p32)。

## 手順 3. シナリオを足す（撮りたい状態がないとき）

既存のシナリオで足りるときは、この手順は飛ばします。

1. `frontend/src/guide/types.ts` の `ScenarioName` に名前を足す（今ある名前は `start` `playing` `select-piece` `drop` `drop-ready` `check` `promotion` `forced-promotion` `checkmate` `resign-confirm` `repetition` `history` `start-settings` `handicap` `timed` `timeout` `cpu-settings` `cpu-game`）。
2. `frontend/src/guide/scenarios.ts` の `SCENARIOS`（`Record<ScenarioName, ...>`）に、同じ名前で局面を返す関数を足す。実際に指せる手順（`after('7776', '3334', ...)` のように指し手を並べる）で到達できる局面にする。
3. `frontend/src/guide/scenarios.test.ts` と `content.test.ts` が通ることを確かめる。`content.test.ts` には「すべての shot の scenario が SCENARIOS にある」というテストがある。

```bash
docker-compose exec -T frontend npx vitest run src/guide
```

期待する結果: テストがすべて通る。

うまくいかないとき: 本番ビルドでは `?scenario=` が無効で、E2E が失敗した記録があります（[ハマりどころ 1](../guide-automation/05-pitfalls.md#p1)）。

## 手順 4. テストが失敗することを確かめてから直す

CLAUDE.md の TDD の決まりです。仕様を変えるなら、先にテストを書いて失敗させます。ガイドの文の決まり（たとえば「後手の王」「先手の玉」が出てこない）は `frontend/src/guide/content.test.ts` などで確かめています。

```bash
docker-compose exec -T frontend npm run test
```

期待する結果: 直す前は新しいテストが失敗し、直したあとは通る。

## 手順 5. 不要になった画像を消す

足した画像の `id` を変えたり、場面をなくしたりしたら、古い画像を消します。撮影は画像を足すだけで、消しません。

```bash
git rm frontend/public/guide/images/<id>.png
```

ただの `rm` で消すと、あとで `git checkout --` したときに復活します（手順 8）。

期待する結果: `git status` に `deleted:` と出る。

うまくいかないとき: 古い画像が残ると、E2E の画像の数の決め打ちや、ガイドとの対応がずれることがあります（[ハマりどころ 7](../guide-automation/05-pitfalls.md#p7)・[8](../guide-automation/05-pitfalls.md#p8)）。

## 手順 6. 撮影と Markdown の生成を実行する

リポジトリ直下で実行します。`guide` サービスは Playwright 公式イメージで動き、リポジトリ全体をマウントするので `docs/manual/` にも書き出せます（frontend サービスでは書き出せません。[ハマりどころ 11](../guide-automation/05-pitfalls.md#p11)）。

全部（静止画 → 動画 → Markdown）を作り直すとき:

```bash
docker-compose up -d
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

`npm run guide` は `package.json` の `guide` スクリプトで、`guide:capture`・`guide:video`・`guide:markdown` を順に動かします。動画は VOICEVOX（読み上げのエンジン）が要ります（[05 動画の作成](05-video.md)）。

静止画だけなら、次のように撮影と Markdown だけを動かします。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture && npm run guide:markdown"
```

撮るのは、入力の指紋が前回と違う画像・画像のファイルがないもの・`--only` で指定したものだけです。全部を撮り直すには `-- --all` を付けます。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --all"
```

期待する出力（`docs/guide-automation/verification/records/logs/2026-12-17-king-gyoku-recapture.log` から。253 枚を `--all` で撮ったとき）:

```text
> simple-shogi-frontend@1.0.0 guide:capture
> tsx scripts/guide/capture.ts

更新 move-done
更新 start-dialog
...
同じ checkmate-board
...
撮影: 253/253 枚を撮影、全体 253 枚（入力が同じ 0 枚は前回のまま。同時 4 枚、出力先 /app/frontend/public/guide/images/）
要確認: 6/253 枚（エラー 0 件・警告 0 件・推奨 7 件）
  check-warning  優先度 6
    推奨: 番号 1 の対象は背景色か文字色が赤系で、赤枠が見分けにくいかもしれません（low-contrast）
...
計測: 253 枚（失敗 0）・撮影 45.4 秒（1 枚あたり 0.2 秒）・画像 24.7 MB（1 枚あたり 98 KB）・要確認 6 枚（エラー 0・警告 0・推奨 7）・手動調整 0 件
報告: /app/frontend/scripts/guide/annotation-report.json
```

- `更新 <id>` は画像を差し替えたこと、`同じ <id>` は前の画像と同じとみなして残したこと（手順 11 の揺れの判定）を表します。
- `撮影:` の行の「入力が同じ N 枚は前回のまま」は、指紋が同じで撮らなかった枚数です。
- 時間の目安: 253 枚を同時 4 枚で撮って 45.4 秒（上のログ）。

うまくいかないとき:

| 症状 | 見るところ |
| --- | --- |
| Vite が接続を拒否する | [ハマりどころ 10](../guide-automation/05-pitfalls.md#p10) |
| `__name is not defined` | [ハマりどころ 3](../guide-automation/05-pitfalls.md#p3) |
| 同じ画面なのに撮るたびに画像が入れ替わる | [ハマりどころ 2](../guide-automation/05-pitfalls.md#p2) |
| ダイアログの画像だけ撮り直される | [ハマりどころ 29](../guide-automation/05-pitfalls.md#p29) |
| `エラー <id>:` や `失敗 <id>:` が出る | 報告の読み方は手順 10。重なり・置き場所なしは `annotation-layout.ts` が例外を投げて撮影を止めます |

## 手順 7. 1 枚だけ撮り直す

`--only <id>` を付けます。指定した画像は、指紋が同じでも必ず撮ります。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --only <id>"
```

存在しない `id` を指定すると、`--only で指定した id がありません: <id>` と出て止まります（`capture.ts`）。

文章（`body`・`caption` など）だけを直したときは、撮り直さずに Markdown だけを作り直せます。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:markdown"
```

`docs/manual/README.md` と `docs/manual/tactics/` は `guide:markdown` が書き出します。手で編集しません（[01 全体像](01-overview.md)）。

期待する結果: `更新 <id>` か `同じ <id>` が 1 行出て、`撮影: 1/1 枚を撮影、全体 N 枚（…）` で終わる。

## 手順 8. コミットする画像を選ぶ

手元で撮った画像と、CI（`Update Guide`）が撮る画像は、文字の描画がわずかに違います（[ハマりどころ 4](../guide-automation/05-pitfalls.md#p4)）。そこで次のように分けます。

| 画像 | 扱い |
| --- | --- |
| 新しく足した画像（`git status` で `??` と出るもの） | 手元で撮ったものをコミットする |
| 新しく足した動画（`frontend/public/guide/videos/<id>.mp4`）と、そのキーフレーム（`frontend/scripts/guide/keyframes/<id>/`） | 手元で録画したものをコミットする |
| 既存の画像の差し替え・`docs/manual/` の変更 | コミットせず、元に戻す |

既存の画像の差し替えを戻すコマンドは次のとおりです。

```bash
git checkout -- frontend/public/guide/images docs/manual
```

新しい画像がないと、PR 直後の CI でガイドの E2E（画像がすべて読み込まれるか）が失敗します。`Update Guide` が動くのは、リリースの準備か、ラベル「撮り直し」の付いた PR だけで（[決まり](../release.md#ガイドの撮り直し)）、付けた PR でも、撮り直しのコミットでは CI が動き直しません（[ハマりどころ 7](../guide-automation/05-pitfalls.md#p7)・[6](../guide-automation/05-pitfalls.md#p6)。仕組みは [07 CI と自動更新](07-ci.md)）。

重要な例外があります。手順 11 のとおり、見た目を変えたのに画像が `同じ` と判定されたときは、画像を消して撮り直します。そのときの差し替えは意図した変更なので、コミットします。

> **注意（2026-12-17 に分かったこと）: 報告ごとコミットすると、CI は撮り直しません。**
> 撮影は、画像ごとの入力の指紋（撮るかどうかを決める値）を `frontend/scripts/guide/annotation-report.json` に書きます。手元で撮り直した差し替えを、この報告と一緒にコミットすると、CI の `Update Guide` は「入力が同じ」と判断して撮影を省きます（ログは `計画: 画像 0/253 枚・動画 0/4 本を撮る（撮影の準備を省く）`）。この場合、手元（Playwright の Docker）で撮った画像がそのまま正になり、上の表の「CI に任せる」は働きません。
> #72（PR #73）と、王と玉の書き分け（PR #74）は、この形で手元の画像をコミットしました。CI の全数撮影（[07 CI と自動更新](07-ci.md)）が動くと、手元と CI の描画の違い（[ハマりどころ 4](../guide-automation/05-pitfalls.md#p4)）で、多くの画像がまとめて差し替わる可能性があります。差し替えの PR が来たら、描画の違いだけかどうかを目で確かめてからマージします。
> どちらを正にするか（手元の画像か CI の画像か）の決まりは、まだ決めていません。

期待する結果: `git status` に、意図した画像・報告・調整の記録だけが残る。

## 手順 9. 生成物の確認とテスト・型チェックを実行する

```bash
docker-compose exec -T frontend npm run test
docker-compose exec -T frontend npm run type-check
```

`package.json` の `test` は `vitest run`、`type-check` は `tsc -b --noEmit` です。開発完了時の手順（Linter・Formatter・push）は CLAUDE.md に従います。

期待する結果: どちらもエラーなく終わる。

## 手順 10. 報告を読む

![注釈の検査の 4 つの層（配置・対象・見た目・変化）と、エラー・警告・推奨の扱い](../images/guide-playbook/check-layers.png)

撮影の最後に、次の形で報告が出ます（`formatConsoleReport`。`annotation-report.ts`）。

```text
要確認: 6/253 枚（エラー 0 件・警告 0 件・推奨 7 件）
  check-warning  優先度 6
    推奨: 番号 1 の対象は背景色か文字色が赤系で、赤枠が見分けにくいかもしれません（low-contrast）
```

- 1 行目: 指摘のある画像の枚数と、段階ごとの件数。
- 画像ごとの行: `<id>  優先度 <数>`。優先度の高い順に並ぶ。
- 指摘の行: `<段階>: <文>（<検査の id>）`。

同じ内容が `frontend/scripts/guide/annotation-report.json` に書かれます（コミットする）。画像の id ごとに `definition`（画像に効く内容定義のハッシュ）、`inputFingerprint`、`findings`、`priority` を持ちます。報告と人の確認の進め方は [08 人の確認](08-review.md) です。

### 段階と優先度

| 段階 | 扱い |
| --- | --- |
| エラー（`error`） | 撮影を止める。画像と報告は書いたうえで、最後に失敗として終わる |
| 警告（`warning`） | 要確認に載せる。人が確かめる |
| 推奨（`recommend`） | 確かめるとよいもの。多いときは上位だけを見る |

画像ごとの優先度は、指摘の「検査の重さ × 段階の係数」の合計です。係数は `checks/index.ts` の `LEVEL_FACTOR` で、エラー 100・警告 10・推奨 1 です。検査ごとの段階は同じファイルの `LEVEL_OVERRIDES`（今は空）で 1 か所から変えられます。

### 検査の層と各検査の id

検査は `frontend/scripts/guide/checks/` の部品です。重さは各部品の `weight` の値です。

| 層 | 何を見るか | 検査の id（段階、重さ）と意味 |
| --- | --- | --- |
| 1 配置 | 赤枠と丸数字の位置 | `outside`（警告、5）赤枠か丸数字が画面の外にはみ出す / `badge-covers-text`（警告、6）丸数字が文字にかかる / `frame-covers-text`（警告、6）赤枠の線が文字にかかる / `adjust-stale`（警告、4）adjust を入れたときから対象の大きさが 8px を超えて変わった / `adjust-unneeded`（警告、2）adjust がなくても同じ配置になる |
| 2 対象 | 注釈の対象が意図した要素で、見えているか | `target-mismatch`（警告、9）対象の名前に `expect` の文字が含まれない / `target-occluded`（警告、8）対象の中心が別の要素に隠れている / `target-too-small`（推奨、3）幅か高さが 12px 未満 |
| 3 見た目 | 注釈が読み取りやすいか | `badges-too-close`（推奨、2）丸数字の中心どうしが近い / `too-many-annotations`（推奨、2）1 枚に注釈が多い / `low-contrast`（推奨、3）対象の背景色か文字色が赤系で、赤枠が見分けにくい |
| 4 変化 | 前回との食い違い | `changed-without-definition`（推奨、4）内容定義は同じなのに画像が 2% を超えて変わった / `definition-without-change`（警告、5）内容定義が変わったのに画像が同じ / `small-change-discarded`（推奨、3）違いを描画の揺れとみなして前の画像を残した |

- 層 1 の重なり（赤枠どうし・2px 未満の間隔、丸数字の置き場所がない）は、検査ではなく `annotation-layout.ts` が例外を投げて撮影を止めます。
- 層 5（AI による確認）は今回使いません（`docs/guide-automation/verification/ai-review.md`）。層 6（人による抜き出し）は [08 人の確認](08-review.md#手順-2-抜き出しの画像を確かめる) にあります。
- 登録は `checks/index.ts` の `CHECKS` です。しきい値の細かい値（丸数字の距離など）はコードを開いて確かめてください。

### 指摘が出たときの対処

| 指摘（検査の id） | まず見ること | 対処 |
| --- | --- | --- |
| `target-mismatch` | 対象の `target` と `expect` | 意図した要素か確かめ、`target` か `expect` を直す |
| `target-occluded` | 開いているダイアログ・重なる要素 | `actions` で閉じるか、対象を変える |
| `outside`・`badge-covers-text`・`frame-covers-text` | 画像を開いて位置を見る | 手動調整（[08 人の確認](08-review.md#手順-3-adjust-を入れる直す)）。ただし、まず自動の配置に任せられないか考える |
| `adjust-unneeded` | 「この adjust は不要です」 | その adjust を消す |
| `adjust-stale` | 調整したときと画面が変わった | 画像で見直し、問題なければ `--only <id> --accept` |
| `definition-without-change` | 内容定義の変更が画像に効いているか | 効いていないなら、変更の意図を見直す。小さな見た目の変更を捨てた疑いは手順 11 |
| `changed-without-definition` | 変わった範囲（`x 0〜480・y 113〜563` など） | 画面の実装を変えたなら想定どおり。意図しない変化なら原因を調べる |
| `low-contrast` | 赤い要素に赤枠がかかるため | 推奨。見分けにくくなければ残す |

## 手順 11. 描画の揺れの判定を理解し、小さな変更を見逃さない

撮り直した画像は、前の画像と画素を比べます（`frontend/scripts/guide/compare.ts`）。

- `CHANNEL_TOLERANCE`（値は 2）: R・G・B の差がこの値以下の画素は、違う画素として数えません。ダイアログの背後の半透明の影が、実行ごとに色が 1〜2 段階揺れるためです（[ハマりどころ 25](../guide-automation/05-pitfalls.md#p25) も参照）。
- `NOISE_PIXELS`（値は 100）: 違う画素がこの数以下なら、描画の揺れとみなして前の画像を残します（`capture.ts` の `different <= NOISE_PIXELS`）。ログには `同じ <id>` と出ます。揺れとして残した画像は、新しく撮った版を捨てます。

100 という値は、記録にある最大の揺れ（「馬」の字の周りの 50 画素。[ハマりどころ 2](../guide-automation/05-pitfalls.md#p2)）に余裕を持たせた値です。初めは 300 でしたが、後手の王将の字を「王」から「玉」に変えたとき（188 画素）を揺れとして捨てたので下げました（2026-12-17。[ハマりどころ 34](../guide-automation/05-pitfalls.md#p34)。記録は `docs/guide-automation/verification/records/2026-12-17-king-gyoku.md`）。境目はテスト（`compare.test.ts`）が確かめます。

### 見た目を変えたのに「同じ」ばかりのとき

画像が揺れとして捨てられたとき、推奨の検査 `small-change-discarded` が次の形で報告に出ます（`checks/change.ts`）。

```text
前の画像と N 画素違いましたが、描画の揺れとみなして前の画像を残しました（違った範囲: ...）。小さな見た目の変更なら、画像を消して撮り直してください
```

意図した変更なら、次の順で直します。

1. 画像を消す（コミットする差し替えなので、`git rm` ではなく `rm` で消してから撮り直す）。

   ```bash
   rm frontend/public/guide/images/<id>.png
   ```

2. 撮り直す（画像が無いので、指紋に関わらず撮られる）。

   ```bash
   docker-compose --profile guide run --rm guide sh -c "npm run guide:capture -- --only <id>"
   ```

3. `git diff --stat` で、画像が変わったことを確かめる。

期待する結果: `更新 <id>` と出て、画像が差し替わる。

うまくいかないとき: 撮影が「253/253 枚を撮影」と出ても画像が 1 枚も変わらないときは、この判定を疑います（[ハマりどころ 34](../guide-automation/05-pitfalls.md#p34)）。

## 手順 12. 確認項目を確かめる

生成した画像を 1 枚ずつ開いて確かめます。目の確かめ方は [08 人の確認](08-review.md#手順-5-画像を目で確かめる) です。

- [ ] 赤枠が意図した要素を囲み、丸数字が重なったり切れたりしていない
- [ ] ダイアログを開いた画面でも注釈が写っている
- [ ] 説明の文言と画像内の文言が一致している
- [ ] `docs/manual/README.md` の画像がすべて表示できる（`docs/manual/README.md` は手で編集しない）
- [ ] アプリの「遊び方」ダイアログで画像が表示される

## 関連

- 仕組みの詳細（経緯つき）: `frontend/scripts/guide/README.md`、[docs/guide-automation/](../guide-automation/README.md)
- 検査を足す・見逃しを検査に取り込む: [08 人の確認](08-review.md)、`docs/guide-automation/verification/cases/README.md`
