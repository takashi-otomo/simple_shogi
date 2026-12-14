# ハマりどころ

このプロジェクトで実際に起きた（または対処が必要だった）問題をまとめます。
コミット ID はこのリポジトリのものです。

## 一覧

| 分類 | 項目 |
|---|---|
| 撮影 | [1](#p1) シナリオが本番ビルドで無効、[2](#p2) 画像が 2 つの版を行き来、[3](#p3) `__name` エラー、[4](#p4) 手元と CI の描画差、[9](#p9) 注釈対象が写らない、[19](#p19) 長い一覧で別の注釈がずれる、[20](#p20) 動画のバイト列が毎回変わる、[21](#p21) 同名のボタンで止まる、[25](#p25) 半透明の部分でキーフレームが違うと判定される、[26](#p26) VOICEVOX のイメージが大きい・版を固定する |
| CI | [5](#p5) bot コミットで再起動、[6](#p6) `[skip ci]` の誤爆、[7](#p7) 新しい画像がなく E2E が失敗、[8](#p8) 枚数の決め打ち、[13](#p13) fork の PR、[14](#p14) `GITHUB_TOKEN` の制限、[17](#p17) コマンド注入、[18](#p18) E2E が遅い、[23](#p23) FFmpeg が入っていない、[24](#p24) Playwright の FFmpeg は WebM だけ |
| 手元の環境 | [10](#p10) Vite が Host を拒否、[11](#p11) 書き出し先がマウント外、[12](#p12) 負荷が高すぎる、[22](#p22) 仮想ディスクが一杯で apt が失敗 |
| アプリ側 | [15](#p15) Esc で選択が消える、[16](#p16) ダイアログのセレクタ |

---

<a id="p1"></a>

## 1. 本番ビルドでは `?scenario=` が無効で、CI の E2E が失敗した

**症状**: CI の E2E で、`?scenario=<名前>` を使うテストがまとめて失敗しました。

**原因**: シナリオは開発時と撮影用ビルドでだけ有効にしています。CI の E2E は `vite build` + `vite preview` で動かすため、指定がないと無効になります。

```ts
// frontend/src/main.tsx
const enabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
```

**対処**（コミット `03537f0`、`.github/workflows/ci.yml`）:

```yaml
- name: Build and start preview server
  env:
    VITE_GUIDE_SCENARIOS: 'true'
  run: |
    npm run build
    npx vite preview --port 8080 --strictPort > /tmp/preview.log 2>&1 &
```

**再発防止 / 見分け方**: `VITE_*` の値は**ビルド時**に埋め込まれます。`preview` の起動時に渡しても効きません。「手元の dev サーバーでは通るのに CI だけ失敗する」ときは、ビルド時の環境変数を疑ってください。撮影や E2E 用にビルドする場所（`update-guide.yml` と `ci.yml`）の両方に指定が必要です。

<a id="p2"></a>

## 2. 撮るたびに画像が 2 つの版を行き来した

**症状**: 画面を変えていないのに、`promotion-dialog.png` が撮り直しのたびに差し替わり、bot のコミットが増えました（`cea10c0`、`df06fe0`、`c725de2` はこの画像だけの変更です）。

**原因**: 文字のアンチエイリアス（輪郭のぼかし）が実行ごとにわずかに揺れます。このプロジェクトでは「馬」の字の周辺で 50 画素（約 38×31 画素の範囲）の違いでした。PNG をそのまま比べると、1 画素でも違えば「変更」になります。

**対処**（コミット `e250368`）: 撮った画像を一時ファイル（`<id>.new.png`）に保存し、前の画像との違いが 300 画素以下なら前の画像を残します。

```ts
// frontend/scripts/guide/compare.ts
/** これ以下の画素数の違いは描画の揺れとみなす（1440×900 の約 0.02%） */
export const NOISE_PIXELS = 300
```

```ts
// frontend/scripts/guide/capture.ts（抜粋）
const same =
  (await exists(path)) &&
  (await countDifferentPixels(browser, path, fresh)) <= NOISE_PIXELS // エラー処理は省略
if (same) {
  await rm(fresh)
  return 'unchanged'
}
await rename(fresh, path)
```

**再発防止 / 見分け方**:

- 撮影ログの「更新」「同じ」を確認します。何も変えていないのに「更新」になる画像は、揺れの可能性があります。
- しきい値には裏の面があります。**本当の変更でも 300 画素以下なら反映されません**（数字 1 文字の変更など）。小さな文言を直したときは、画像が更新されたかを目で確かめ、必要なら元の PNG を削除してから撮り直してください（前の画像がなければ必ず保存されます）。

<a id="p3"></a>

## 3. `page.evaluate` に関数を渡すと `__name is not defined`

**症状**: `tsx` で実行した撮影スクリプトで、ブラウザ側の処理が `__name is not defined` で失敗します。

**原因**: `page.evaluate` は関数を文字列にしてブラウザへ送ります。`tsx`（内部は esbuild）は、名前の付いた関数に `__name(...)` という補助コードを差し込むことがあります。この `__name` は Node 側にしかないため、ブラウザでは未定義です。

**対処**（`frontend/scripts/guide/compare.ts`）: 中で `load` や `pixels` といった関数を定義する処理は、スクリプトを**文字列**で渡します。

```ts
// tsx の変換が関数に補助コードを足すとブラウザ側で動かないため、文字列で渡す
return (await page.evaluate(`(async () => {
  const load = (src) => new Promise(/* ... */)
  // ...
})()`)) as number
```

値は `JSON.stringify()` で埋め込みます。

**再発防止 / 見分け方**: `highlight.ts` のように、内側で関数に名前を付けない `evaluate` は関数のままで動いています。`evaluate` の中に `const foo = () => ...` を足したときは要注意です。文字列にすると型チェックが効かないので、短く保ちます。

<a id="p4"></a>

## 4. 手元の Docker と CI で文字の描画が違う

**症状**: 手元で撮った画像を CI が撮り直すと、差し替えになります。このプロジェクトの最初の CI 撮影（`3dff214`）では 16 枚中 7 枚が差し替わり、違いは 1 枚あたり約 1.5 万〜4 万画素でした。揺れ（50 画素）とは桁が違い、300 画素のしきい値では吸収できません。

**原因**: 手元は Playwright 公式イメージ（`mcr.microsoft.com/playwright:v1.66.0-noble`）の中、CI は `ubuntu-latest` に Chromium を入れて撮っています。入っているフォントや描画の環境が同じではありません。

**対処**（`.claude/skills/generate-manual/SKILL.md` の手順 6）: 既存の画像は CI の撮影を正とし、手元で撮った版はコミットしません。

```bash
git checkout -- frontend/public/guide/images docs/manual
```

**再発防止 / 見分け方**: 「撮影する環境」を 1 つに決めて、運用ルールに書きます。CI も同じコンテナにそろえる方法は [06](06-improvements.md) を参照してください。

<a id="p5"></a>

## 5. bot のコミットで CI と Update Guide がもう一度起動した

**症状**: Update Guide が画像をコミットすると、CI と Update Guide がまた起動し、ジョブが 1 つもない「失敗」の実行（承認待ちになった実行）が残りました。

**原因**: bot が PR ブランチに push すると、PR の `synchronize` イベントが発生します（[14](#p14) も参照）。

**対処**（コミット `03115c6`）: 2 段で防ぎます。

```bash
# update-guide.yml: bot のコミットは CI を省略させる
git commit -m "docs: 遊び方ガイドのスクリーンショットを更新 [skip ci]"
```

```yaml
# ci.yml の各ジョブ（update-guide.yml にも同じ条件）
if: github.actor != 'github-actions[bot]'
```

`ci.yml` の結果をまとめる `e2e` ジョブは `if: always() && github.actor != 'github-actions[bot]'` です。

**再発防止 / 見分け方**: Actions の一覧で、実行者が `github-actions[bot]` の実行が増えていないかを確認します。ジョブを追加したら、同じ条件を付け忘れないでください。

<a id="p6"></a>

## 6. 説明文に `[skip ci]` と書いたら CI が動かなかった

**症状**: 人が作った `03115c6` で CI が動きませんでした。

**原因**: コミットの説明文（本文）に「bot のコミットメッセージに `[skip ci]` を付ける」と書いたためです。GitHub は件名だけでなく本文の文字列にも反応します。

**対処**（コミット `bd04c15`）: 空のコミットを足して CI を起動しました。

```bash
git commit --allow-empty -m "ci: 直前のコミットで省略された CI を起動する"
git push
```

**再発防止 / 見分け方**: コミットメッセージにこの文字列そのものを書かず、「CI を省略する指定」のように言い換えます。squash マージの本文に混ざる場合も同じです。push したのに実行が 1 件も現れないときは、`git log -1 --format=%B` を確認してください。

<a id="p7"></a>

## 7. 新しい手順を足すと、CI の E2E が失敗したままになる

**症状**: ガイドに画像付きの手順を足した PR で、E2E の「すべての画像が読み込まれ、代替テキストがある」が失敗します。

**原因**: 次の 2 つが重なります。

1. CI と Update Guide は同じコミットで並行して動くので、CI の時点では新しい画像がまだありません。
2. Update Guide が後から画像をコミットしても、そのコミットは `[skip ci]` なので CI は動き直しません。

**対処**: **新しく足した画像だけ**は、手元で撮ったものを PR に含めます（`SKILL.md` の手順 6）。

| 画像 | 扱い |
|---|---|
| 新規（`git status` で `??`） | 手元の撮影分をコミットする |
| 既存の差し替え・`docs/manual/README.md` | コミットしない（CI に任せる） |

**再発防止 / 見分け方**: `content.ts` に `shot` を足したら、同じ PR に PNG があるかを確認します。手元の版と CI の版の差が大きければ、Update Guide が後で差し替えます。

<a id="p8"></a>

## 8. E2E が画像の枚数を 16 と決め打ちしていた

**症状**: 「待った」の手順を追加して画像が 17 枚になったら、`Expected: 16 / Received: 17` で失敗しました。

**原因**: 内容定義と別の場所に、同じ情報（枚数）を持っていました。

**対処**（コミット `91a082b`、`frontend/e2e/guide.spec.ts`）: 内容定義 `GUIDE` から数えます。

```ts
const shotCount = GUIDE.sections
  .flatMap((section) => section.steps)
  .filter((step) => step.shot).length
await expect(images).toHaveCount(shotCount)
```

**再発防止 / 見分け方**: 内容定義から計算できる値は、テストに直接書きません。ただし、目次のセクション名のように「勝手に変わったら気付きたい」ものは、あえて書く選択もあります（このプロジェクトでは `SECTION_TITLES` を書いています）。

<a id="p9"></a>

## 9. 注釈の対象が画面外や欄の外にあって写らない

**症状**: 対局履歴の「履歴をすべて削除」が、欄の下のほうにあるため画像に写りませんでした。

**原因**: 左右の列の高さが盤の高さで決まり、対局履歴の欄が途中で切れていました。欄の中はスクロールできるので、撮影前にスクロールしていないと対象が見えません。

**対処**（`6156ddc`）: 2 つ行いました。

```ts
// capture.ts: 撮影前に、注釈対象を画面に出す
for (const { locator } of highlights) {
  await locator.scrollIntoViewIfNeeded()
}
```

```css
/* App.css: 左右の列を、盤の高さと画面の残りの高さの大きいほうに合わせる */
.app__side { display: flex; flex-direction: column; contain: size; }
.app__side > .record-panel { flex: 1; }
```

**再発防止 / 見分け方**: `locator.waitFor({ state: 'visible' })` は、スクロールする欄に隠れた要素でも通ることがあります。撮影が成功しても、画像は 1 枚ずつ目で確認してください。

> この対処には副作用がありました。すべての対象をスクロールで出すと、別の対象が欄の外へ押し出されます。[#19](#p19) で直しています。

<a id="p10"></a>

## 10. Docker の `guide` サービスから開くと Vite が拒否する

**症状**: `guide` コンテナから `http://frontend:8080` を開くと、ページが表示されません（ホストが許可されていないというエラーになります）。

**原因**: Vite の dev サーバーは、許可していない Host 名のリクエストを拒否します。`frontend` は Docker Compose のサービス名です。

**対処**（`frontend/vite.config.ts`）:

```ts
server: {
  host: '0.0.0.0',
  port: 8080,
  // ガイド撮影用の guide コンテナから http://frontend:8080 で開くため
  allowedHosts: ['frontend'],
}
```

**再発防止 / 見分け方**: 撮影スクリプトは HTTP の状態が正常でなければ、URL と状態コードを出して止まります。サービス名を変えたら、`allowedHosts` と `BASE_URL` も変えます。

<a id="p11"></a>

## 11. `frontend` サービスからは `docs/manual/` に書き出せない

**症状**: `docker-compose exec frontend` で生成しても、リポジトリの `docs/manual/` に反映されません。

**原因**: `frontend` サービスは `./frontend:/app` しかマウントしていません。

**対処**（`docker-compose.yml`）: `guide` サービスはリポジトリ全体をマウントします。

```yaml
guide:
  image: mcr.microsoft.com/playwright:v1.66.0-noble
  profiles: ["guide"]
  working_dir: /app/frontend
  volumes:
    - .:/app
    - guide_node_modules:/app/frontend/node_modules
```

**再発防止 / 見分け方**: 生成物の書き出し先がマウントの内側にあるかを確認します。`node_modules` は専用ボリュームに分け、ホストや他のサービスと混ぜません。イメージのタグは `package.json` の `playwright` のバージョンとそろえます。

<a id="p12"></a>

## 12. 複数の作業が同時に 3 ブラウザの E2E を動かした

**症状**: 3 つの作業が同時に E2E を実行し、CPU が約 1050%、メモリが約 4.7GB になりました（作業中の実測値です）。

**原因**: ブラウザは 1 つでも重く、「ブラウザの数 × ワーカー数 × 同時に走る作業の数」で増えます。

**対処**（`frontend/playwright.config.ts`）:

```ts
// 手元の PC の負荷を抑えるため、同時に動かすブラウザは 2 つまで
workers: process.env.CI ? undefined : 2,
```

**再発防止 / 見分け方**: 開発中は Chromium だけ・1 ワーカーから始めます。

```bash
npx playwright test --project=chromium --workers=1
```

AI エージェントなどに並行して作業させる場合は、E2E を動かす担当を 1 つに決めてください。`workers: 2` は 1 回の実行の中の制限で、実行が複数あれば掛け算になります。

<a id="p13"></a>

## 13. fork からの PR では push できない

**症状**: 外部の fork から来た PR では、画像をコミットできません。

**原因**: fork の PR では `GITHUB_TOKEN` が読み取り専用になります。

**対処**（`.github/workflows/update-guide.yml`）:

```yaml
if: >-
  github.event.pull_request.head.repo.full_name == github.repository &&
  github.actor != 'github-actions[bot]'
```

**再発防止 / 見分け方**: fork の PR では Update Guide が「スキップ」になります。画像はマージ後に別の PR で撮り直す運用にします。回避のために `pull_request_target` へ変えるのは避けてください。PR のコードを書き込み権限付きで実行することになります。

<a id="p14"></a>

## 14. `GITHUB_TOKEN` で push したコミットは、必須チェックが待機のままになりうる

**症状**: bot のコミットが PR の最新コミットになると、そのコミットにはチェックの結果がありません。必須チェックを設定していると、マージできないことがあります。

**原因**: `GITHUB_TOKEN` による操作は、ワークフローを自動では起動しない（または承認が必要になる）仕様です。GitHub の現在の文書では、`GITHUB_TOKEN` を使うワークフローが PR を作成・更新した場合の `pull_request` 実行は**承認待ち**になり、それ以外のイベントは（`workflow_dispatch` などを除き）実行を作りません。さらにこのプロジェクトでは `[skip ci]` を付けているため、実行されません。省略されたワークフローの必須チェックは「待機」のままになります。

**対処**: 現在は `main` にブランチ保護を設定していないため、マージは止まりません。必須チェックを使う場合は、手元から空でないコミットを追加するか、GitHub App のトークンや PAT で push する方式に変えます（[06](06-improvements.md) を参照）。

**再発防止 / 見分け方**: PR のチェック欄が「Expected — Waiting for status to be reported」のままなら、最新コミットが bot のものかを確認します。仕様は変わることがあるので、導入時に [GitHub の文書](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow) で確認してください。

<a id="p15"></a>

## 15. 遊び方ダイアログを Esc で閉じると、駒の選択まで消えた

**症状**: 盤で駒を選んだまま「遊び方」を開き、Esc で閉じると、選択も解除されます。

**原因**: 盤の「Esc で選択解除」は `document` でキーを受けています。ダイアログ側の `stopPropagation()` は、フォーカスがダイアログ内にある間は効きますが、見出しなどを押してフォーカスが外れると効きません。

**対処**: ガイド側で Esc を止めたうえで（`GuideDialog.tsx`）、ダイアログが画面にある間は選択解除をしないようにしました（`e4106e4`、`frontend/src/App.tsx`）。

```ts
const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  // 「遊び方」などのダイアログが出ているときは、ダイアログを閉じる操作にだけ使う
  if (document.querySelector('[role="dialog"]')) return
  dispatch({ type: 'CLEAR_SELECTION' })
}
```

**再発防止 / 見分け方**: ヘルプを後から足すと、元の画面のキー操作とぶつかります。「開いて閉じたら、元の状態のまま」を E2E にします。本文や見出しを**押した後**の Esc も試してください（`guide.spec.ts` の「開閉」）。

<a id="p16"></a>

## 16. ダイアログが `<dialog>` ではなく `div[role="dialog"]`

**症状**: `dialog` というタグ名のセレクタでは、要素が見つかりません。

**原因**: このアプリの `Dialog` コンポーネントは `<div role="dialog" aria-modal="true">` です。

**対処**: role で指定します。

```ts
// content.ts の注釈対象
css('[role="dialog"] [data-kind="primary"]')
// E2E
page.getByRole('dialog', { name: '遊び方' })
```

**再発防止 / 見分け方**: 注釈の重ね方にも影響します。`highlight.ts` は `:modal`（`showModal()` で開いた要素）があるときだけ、注釈を popover にして top layer に載せます。このアプリでは該当しないので、`z-index` で上に重ねています。`<dialog>` を使うアプリでは top layer の分岐が必要になります。

注釈対象が 1 つに定まることは、`frontend/src/guide/targets.test.tsx` がブラウザなしで検査します。

<a id="p17"></a>

## 17. ブランチ名を `run:` に直接埋め込むと危険

**症状**: 問題が起きる前に設計で避けた点です。

**原因**: ブランチ名は PR を作る人が自由に決められます。`run:` の中の `${{ github.head_ref }}` は、シェルを実行する前に文字列として展開されるため、`$(...)` などがコマンドとして実行されます。

**対処**（`update-guide.yml`）: 環境変数で渡し、シェルでは引用符で囲んで参照します。

```yaml
env:
  TARGET_BRANCH: ${{ github.head_ref }}
# ...
run: git push origin "HEAD:${TARGET_BRANCH}"
```

**再発防止 / 見分け方**: `run:` の中に `${{ github.head_ref }}`、PR のタイトルや本文などが直接書かれていないかを確認します。

<a id="p18"></a>

## 18. E2E を 1 ジョブで 3 ブラウザ回すと遅い

**症状**: 1 ジョブでは E2E だけで約 6〜9 分かかりました（テストが失敗して再試行した実行では、10 分を超え、長いもので約 26 分）。

**原因**: 3 ブラウザ分のテストを、1 台の小さなマシンで順に処理していました。

**対処**（コミット `c1f1f85`、`ci.yml`）: 3 ブラウザ × 3 分割の 9 ジョブにして、CI 全体が約 4 分になりました。

```yaml
strategy:
  fail-fast: false
  matrix:
    browser: [chromium, firefox, webkit]
    shard: [1, 2, 3]
steps:
  # ...
  - run: npx playwright install --with-deps ${{ matrix.browser }}
  - run: npx playwright test --project=${{ matrix.browser }} --shard=${{ matrix.shard }}/3
```

分割すると必須チェックの名前が変わるので、結果をまとめる `e2e` ジョブを置いています。

**再発防止 / 見分け方**: 全体の時間は一番遅いジョブで決まります。実測した回では `firefox 1/3` が 229 秒で、そのうちブラウザの準備が 157 秒でした（テストは 58 秒）。分割を増やしても準備時間は減りません。また、ジョブを増やすと合計の実行時間は増えます（[07](07-when-to-use.md#cost) を参照）。

<a id="p19"></a>

## 19. 長い一覧を画面に出そうとして、同じ欄の別の注釈がずれた

**症状**: `history-list.png` で、注釈 ②（統計）の赤枠が何もない場所（後手の駒台の上）を囲んでいました。③（対局ごとの結果）の赤枠は、対局履歴の欄から画面の下までははみ出していました。撮影はエラーなく成功していました。

**原因**: 2 つあります。

- [#9](#p9) の対処で、撮影前にすべての対象へ `scrollIntoViewIfNeeded()` をかけていました。一覧は欄より長いので、一覧を出そうとして欄がスクロールし、上にある統計が欄の外へ出ました。統計の座標は欄の外を指したまま取得されます。
- 赤枠を `boundingBox()`（要素全体の大きさ）で描いていたので、欄に隠れた部分まで枠が伸びていました。

**対処**（PR #7）: 

```ts
// capture.ts: まったく見えていない対象だけをスクロールで出す
for (const { locator } of highlights) {
  if ((await visibleBox(locator)) === null) {
    await locator.scrollIntoViewIfNeeded()
  }
}
```

```ts
// highlight.ts: 要素の矩形を、overflow が visible 以外の祖先と画面の矩形で切り詰める
export async function visibleBox(locator: Locator) {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    let left = Math.max(rect.left, 0)
    let top = Math.max(rect.top, 0)
    let right = Math.min(rect.right, window.innerWidth)
    let bottom = Math.min(rect.bottom, window.innerHeight)
    for (let node = element.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const clip = node.getBoundingClientRect()
        left = Math.max(left, clip.left)
        top = Math.max(top, clip.top)
        right = Math.min(right, clip.right)
        bottom = Math.min(bottom, clip.bottom)
      }
    }
    if (right - left < 1 || bottom - top < 1) return null
    return { x: left, y: top, width: right - left, height: bottom - top }
  })
}
```

**再発防止 / 見分け方**: 1 枚に複数の注釈があり、対象が同じスクロール欄の中にある画像は、とくに注意して目で確認します。どの赤枠も、欄の内側に収まり、説明どおりの要素を囲んでいるかを見ます。

<a id="p20"></a>

## 20. 動画はバイト列が毎回変わるので、出力の比較では撮り直しを判定できない

**症状**: 画面が何も変わっていないのに、`Update Guide` のたびに MP4 が差分になり、PR にコミットが積み重なります。

**原因**: 画像は出力を画素で比べて「同じ」を判定できます（[2](#p2)）。動画は、録画の開始のずれやエンコーダーの揺れで、見た目が同じでもバイト列が毎回変わるためです。

**対処**: 動画そのものを比べず、手順ごとのキーフレーム（静止画）を前回と比べます。定義のハッシュも同じで、違う画素が 300 個以下なら、動画を書き換えません。前回のキーフレームとマニフェストは `frontend/scripts/guide/keyframes/<id>/` に置き、コミットします。

**再発防止 / 見分け方**: 録画の見た目や変換の設定を変えたら、`video-manifest.ts` の `RECORDER_VERSION` を上げます。上げないと、定義のハッシュが変わらず、変えた設定で撮り直されません。

<a id="p21"></a>

## 21. ダイアログと背後で同じ名前のボタンがあると、ダイアログに絞らないと止まる

**症状**: 録画が「対局を始める」ボタンを押そうとして止まり、タイムアウトします。

**原因**: 「対局を始める」は、ヘッダーと、開始ダイアログの両方にあります。ダイアログの外も含めて探すと、背後のボタン（ダイアログに隠れて押せない）を押そうとします。

**対処**: 動画の操作の対象は、`content.ts` の `shot` と同じように、ダイアログの中の要素に絞って指定します。

**再発防止 / 見分け方**: 動画の定義を足したら、`--only <id>` で 1 本録画して確かめます。

<a id="p22"></a>

## 22. Docker の仮想ディスクが一杯だと、apt が署名の検証に失敗する

**症状**: `guide` 用のイメージのビルドで、`apt-get update` や `install` が署名の検証エラーで失敗します。どのイメージでも同じです。

**原因**: 手元の Docker の仮想ディスクが一杯（フェーズ 0 では 59GB 中 57GB、空き 0）で、apt が一時ファイルを書けなかったためです。メッセージからは容量不足と分かりません。

**対処**: `docker system df` で空きを確認し、使われていないイメージを削除します（`docker image prune -a`）。フェーズ 0 では 18.87GB を削除し、空きが 18.2GB になりました。

**再発防止 / 見分け方**: apt の署名や検証のエラーが出たら、ネットワークより先にディスクの空きを疑います。

<a id="p23"></a>

## 23. `ubuntu-latest` には FFmpeg が入っていない

**症状**: CI の録画が `ffmpeg が見つかりません` で失敗します。手元（`guide` サービス）では動きます。

**原因**: 手元は `frontend/Dockerfile.guide` で FFmpeg を入れたイメージですが、GitHub のランナーの `ubuntu-latest` には FFmpeg が入っていません。

**対処**: `update-guide.yml` で FFmpeg を apt で入れます。E2E（`ci.yml` の `e2e-shard`）と同じ方法で、`.deb` を `actions/cache` に保存します。キーは `guide-ffmpeg-<ImageOS>-<ImageVersion>` で、ブラウザの E2E のキャッシュとは別にします。導入にかかった秒数はログに出ます。

**再発防止 / 見分け方**: ランナーのイメージが更新されるとキーが変わり、一度だけ全部ダウンロードします。`ImageOS` と `ImageVersion` はランナーの環境変数で、`env` コンテキストからは読めません。シェルで読んでステップの出力に渡します。

<a id="p24"></a>

## 24. Playwright 同梱の FFmpeg は WebM しか作れない

**症状**: `npx playwright install` で入る `ffmpeg` で MP4 に変換しようとすると、エンコーダーが見つかりません。

**原因**: Playwright が録画のために同梱している FFmpeg は、WebM（VP8）の出力だけを持つ小さなビルドで、H.264（`libx264`）がありません。

**対処**: 別に FFmpeg（apt の `ffmpeg`、`libx264` と `ffprobe` を含む）を入れ、録画した WebM を MP4 に変換します。

**再発防止 / 見分け方**: `ffmpeg -encoders | grep libx264` で確かめます。

<a id="p25"></a>

## 25. 半透明の部分で、手元と CI のキーフレームが違うと判定される

**症状**: 手元で録画した動画をコミットすると、PR の `Update Guide` が「成るかどうかの選び方」だけを「キーフレーム 1 枚目の画面が変わりました」と判定して作り直し、bot がコミットを足しました（PR #18）。

**原因**: 1 枚目のキーフレームは成りのダイアログを開いた画面で、背後に半透明の影がかかっています。この部分は、手元と CI で色が 1〜2 段階違って描かれます。色が 1 段階でも違えば数える比較だったため、8,074 画素が違うと判定され、閾値の 300 画素を超えました。色が 3 段階以上違う画素は 36 個だけでした。

**対処**: キーフレームの比較では、R・G・B のどれも差が 2 以下の画素を数えないようにしました（`video-manifest.ts` の `KEYFRAME_CHANNEL_TOLERANCE`、`compare.ts` の `countDifferentPixels` の引数 `tolerance`）。静止画の比較は、これまでどおり 1 段階の差も数えます。

**再発防止 / 見分け方**: 2 枚のキーフレームの差を `ffmpeg -i a.png -i b.png -filter_complex "blend=all_mode=difference"` で画像にし、差の大きさ別に画素を数えると、描画の揺れか本当の変化かを見分けられます。

<a id="p26"></a>

## 26. VOICEVOX のイメージは約 2GB で、版を固定しないと動画が作り直される

**症状**: 読み上げ用の `voicevox` サービスを初めて起動すると、イメージの取得に時間がかかり、手元の Docker の空き容量が減ります。

**原因**: `voicevox/voicevox_engine` のイメージは約 2GB あります。また、`latest` を使うと、エンジンの版が変わって声や読みが変わることがあり、動画が意図せず作り直されます。

**対処**: イメージの版を `cpu-0.26.2` に固定しています（`docker-compose.yml` と `update-guide.yml` の両方）。空き容量が足りないときは、[22](#p22) と同じく `docker system df` で確かめます。

**再発防止 / 見分け方**: 版を上げるときは、`docker-compose.yml` と `update-guide.yml` を同時に変え、`RECORDER_VERSION` を上げて、読み上げを聞き直します。

<a id="p27"></a>

## 27. ページ内で取った時刻が、固定した時計の日時を基準にしている

**症状**: 読み上げ付きの録画で、「録画開始のずれ」が 236,869,065ms（約 65.8 時間）と出て、3 本とも「映像がありません」で失敗しました（フェーズ 3）。

**原因**: 録画開始のずれを測る目印の時刻を、ページ内の `performance.timeOrigin + performance.now()` で取っていました。撮影ではキーフレームを安定させるため、`page.clock.setFixedTime` で画面の時計を 2026-12-10 21:00 に固定しています。この固定は `Date` だけでなく `performance` の基準にも効くので、ページ内の時刻は実際の時刻より約 65.8 時間前になり、Node 側の時刻と比べられませんでした。

**対処**: 目印を出すスクリプトは、表示を終えたら（2 回の `requestAnimationFrame` のあと）解決するだけにし、時刻は Node 側の `Date.now()` で取るようにしました（`capture-video.ts`）。手元では、ずれは 3 本とも約 -300ms でそろいました。

**再発防止 / 見分け方**: 録画中のページ内の時刻（`Date`、`performance`）は、計測に使いません。ずれのログが数百ミリ秒の範囲を大きく超えたら、時刻の基準を疑います。

<a id="p28"></a>

## 28. `guide:audio` で字幕だけ直すと、動画に古い画面が残る

**症状**: 完成基準 H4 の試験で、開始ダイアログのボタン名を「対局を始める」から「対局開始」に変え、事情を知らないエージェントに Skill の手順でガイドを直させました。エージェントは早見表の「字幕を変えたら `guide:audio`」に従ったので、字幕と読み上げは「「対局開始」を押すと…」になりました。ところが、映像のダイアログには古い「対局を始める」が写ったままでした。

**原因**: 2 つあります。

- `guide:audio` は録画しないので、画面の変化を知る手段がありません。早見表も、画面を変えた場合を区別していませんでした。
- キーフレームは各手順の**あと**の画面だけで、録画の最初の画面（開始ダイアログ）を含んでいませんでした。続けて通常の録画をすると作り直されましたが、それはボタンの幅が変わってクリック位置とカーソルがずれたからで、たまたまでした。説明文だけの変更なら見逃していました。

**対処**:

- キーフレームに最初の画面（最初の手順の前）を足しました（`keyframeCount`、`RECORDER_VERSION` 4）。CI の録画で、最初の画面の変化も検出して作り直します。
- Skill と README の早見表を、「画面を変えていないときの微調整は `guide:audio`」「画面を変えたら `guide:video`」に分けました。`guide:audio` の成功時にも、映像を録画し直していないことを表示します。

**再発防止 / 見分け方**: 動画の最初の数秒（字幕の開始の少しあと）を切り出し、画面の文言と字幕が一致しているかを見ます。

<a id="p29"></a>

## 29. 画面が変わっていないのに、ダイアログの静止画だけ撮り直される

**症状**: テロップを足した PR（#26）の `Update Guide` が、画面を変えていないのに静止画 6 枚（`promotion-dialog`、`promotion-forced`、`checkmate-result`、`resign-confirm`、`reset-confirm`、`repetition-result`）を撮り直してコミットしました。どれもダイアログを開いた画面です。手元でも、同じ 6 枚だけが `git status` で変更ありになることがありました。

**原因**: ダイアログの背後の半透明の影が、実行ごとに色が 1〜2 段階揺れて描かれます。影は画面の広い範囲にかかるので、色の差がわずか 1 段階でも、違う画素は 3〜4 万になります（`main` の版との比較で 34,120〜44,268 画素）。静止画の比較は色の差をすべて数えていたので、揺れだけで閾値（300 画素）を大きく超えていました。動画のキーフレームでは、フェーズ 1 で同じ現象に気づいて色の差 2 段階までを数えないようにしていましたが（[25](#p25)）、静止画の比較には入れていませんでした。

**対処**: 色の差の許容（`CHANNEL_TOLERANCE = 2`、`compare.ts`）を静止画の比較にも使うようにし、キーフレームの許容もこの値を共有するようにしました。許容 2 で比べると、6 枚の違う画素は 0〜41 で、閾値を下回ります。CI が撮った版を置いたまま手元で撮影すると、17 枚とも「同じ」と判定されました。

**再発防止 / 見分け方**: 撮り直された画像の差が、半透明の重なり（影、ぼかし）の範囲だけに広がっていて、色の差がほとんど 1〜2 段階なら、描画の揺れです。比較に新しい種類の画像を足すときは、同じ許容を使います。

<a id="p30"></a>

## 30. テロップの見た目を変えても、動画が作り直されない

**症状**: テロップの位置と見た目（`telop.ts` の `TELOP_STYLE` と配置の計算）を変えて `guide:video` を実行すると、3 本とも「同じ」と判定され、古い見た目のテロップが残りました。

**原因**: 作り直しの判断に使うハッシュ（`definitionHash`、`structureHash`）は、`content.ts` の動画の定義と録画の設定から計算していました。テロップの見た目や配置の決まりは `telop.ts` の定数にあり、ハッシュに入っていませんでした。キーフレームはテロップを重ねる前の画面なので、比較でも違いが出ません。

**対処**: 見た目と配置の決まりを `TELOP_DESIGN` にまとめ、テロップを 1 つでも使う動画のハッシュにだけ含めるようにしました。テロップのない動画のハッシュは変わらないので、見た目を変えても作り直されません（固定値のテストで確かめています）。

**再発防止 / 見分け方**: 録画のあとに映像へ加える処理（テロップ、今後のカメラワーク）の決まりを変えるときは、その値がハッシュに入っているかを確かめます。入っていなければ、録画をし直しても「同じ」と判定されます。

<a id="p31"></a>

## 31. カメラの計算を変えても、動画が作り直されない

**症状**: カメラワークの切り抜き方（盤の下端を保つ下限）を `camera.ts` に足して `guide:video` を実行すると、カメラを付けた動画も「同じ」と判定されました。

**原因**: カメラの決まり（`CAMERA_DESIGN`）はハッシュに入っていましたが、中身は倍率の上限や動きの秒数などの値だけでした。計算の方法そのものを変えても、値は変わらないのでハッシュも変わりません。キーフレームは拡大する前の画面なので、比較でも違いが出ません。[30](#p30) と同じ種類の見落としです。

**対処**: `CAMERA_DESIGN` に計算方法の版（`version`）を足し、計算を変えたら上げることにしました。版を上げると、カメラのある動画だけが作り直されます。

**再発防止 / 見分け方**: 録画のあとに映像へ加える処理は、値だけでなく計算の方法もハッシュに反映させる必要があります。計算を変えたのに「同じ」と出たら、版を上げ忘れていないかを確かめます。


<a id="p32"></a>

## 32. 隣り合う要素の注釈どうしが重なる

**症状**: 開始ダイアログの画像で、「キャンセル」（②）と「対局を始める」（①）の赤枠がくっつき、①の丸数字が②の枠にかかっていました。撮影は成功し、エラーも出ません。同じ種類の重なりが、ほかに 8 枚ありました（盤のマス、ヘッダーのボタンの 3 つ並び、ダイアログのボタンなど）。

**原因**: 注釈を描く処理は、どの要素にも同じ形（要素の 4px 外側の枠と、枠の左上の角に置く丸数字）で描くだけで、隣の注釈との重なりを確かめていませんでした。ネイティブのダイアログ（`showModal()`）の前に注釈を出すための top layer の扱い（[16](#p16)）とは別の問題です。

**対処**: 配置を決める純粋な関数 `layoutAnnotations`（`scripts/guide/annotation-layout.ts`）を足し、`highlight.ts` から呼ぶようにしました。

- 枠: 隣の枠の外側と 2px 以上離れるよう、近い側の余白だけを詰めます。盤のマスのように間がほとんどないときは、枠を要素の内側へ下げます（5px まで）。
- 丸数字: 枠の角（左上 → 右上 → 左下 → 右下）、角がすべて塞がっていれば辺の中央（上 → 下 → 左 → 右）に置き、ほかの枠と丸数字にかからない最初の場所を選びます。
- 要素どうしが重なっているときと、丸数字の置き場所がないときは、撮影をエラーで止めます。

**再発防止 / 見分け方**: 重なりは目で見ないと気づけず、撮影の成功だけでは分かりません。注釈の描き方を変えるときは、`annotation-layout.test.ts` に実寸に近い例（隣り合うボタン、斜めに接する盤のマス、3 つ並びの真ん中）を足します。
