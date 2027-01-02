# 遊び方ガイド自動生成：処理の流れ

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

[01-architecture.md](01-architecture.md) の構成を、処理の順に説明します。コードは実物からの抜粋で、省略した箇所は `// …` と書きます。

## 1. 内容定義

型は `frontend/src/guide/types.ts` にあります。`Guide` → `GuideSection`（章）→ `GuideStep`（手順）→ `GuideShot`（画像）という階層です。

```ts
// frontend/src/guide/types.ts
export type GuideTarget =
  | {
      role: 'button' | 'dialog' | 'region' | 'tab' | 'status' | 'list' | 'img'
      name: string
      exact?: boolean
    }
  | { css: string }

export interface GuideHighlight {
  target: GuideTarget
  label: number    // 丸数字の番号（1 から）
  caption: string  // 番号の説明
}

export type GuideAction = { type: 'click'; target: GuideTarget } | { type: 'press'; key: string }

export interface GuideShot {
  id: string               // 画像ファイル名（拡張子なし）
  scenario: ScenarioName
  actions?: GuideAction[]  // 撮影前の操作
  highlights: GuideHighlight[]
  alt: string
}

export interface GuideStep {
  title: string
  body: string[]           // 段落ごとの本文
  shot?: GuideShot
}

export interface GuideSection {
  id: string
  title: string
  intro?: string
  steps: GuideStep[]
}
```

対象（`target`）は 2 通りで指定します。`{ role, name }` は Playwright の `getByRole`、`{ css }` は CSS セレクタです。Skill（`generate-manual`）では `{ role, name }` を優先する方針です。

記述例です。

```ts
// frontend/src/guide/content.ts
const button = (name: string): GuideTarget => ({ role: 'button', name, exact: true })

// …
{
  title: '投了する',
  body: [
    '「投了」を押して「投了する」を選ぶと、手番側の負けで終局し、結果が対局履歴に保存されます。「対局を続ける」で戻れます。'
  ],
  shot: {
    id: 'resign-confirm',
    scenario: 'resign-confirm',
    actions: [{ type: 'click', target: button('投了') }],
    alt: '投了の確認ダイアログ',
    highlights: marks(
      [button('投了する'), '投了して終局する'],
      [button('対局を続ける'), '投了せずに戻る']
    )
  }
}
```

`marks()` は、渡した順に 1 から番号を振る補助関数です。現在の `GUIDE` は 8 章、17 手順で、すべての手順に画像があります。

## 2. 撮影用シナリオ

### 局面の作り方

`frontend/src/guide/scenarios.ts` は、実際の指し手を順に指して（`playInSession`）局面を作ります。指し手は短い文字列で書きます。`'7776'` は ７七から７六、末尾の `+` は成る、`=` は成らない、`'bishop*95'` は角を９五に打つ、という意味です。

```ts
// frontend/src/guide/scenarios.ts
function play(session: GameSession, code: MoveCode): GameSession {
  const result = playInSession(session, parseMoveCode(code))
  // 指し手の指定を間違えたまま撮影しないようにする
  if (!result.ok) throw new Error(`指せない手です: ${code}`)
  return result.session
}

const after = (...codes: MoveCode[]): GameSession => codes.reduce(play, started())
```

`SCENARIOS` は、シナリオ名から `{ session, history }` を返す関数の一覧です。名前は 11 個あります（`start`、`playing`、`select-piece`、`drop`、`check`、`promotion`、`forced-promotion`、`checkmate`、`resign-confirm`、`repetition`、`history`）。対局履歴を持つのは `history` だけで、固定の日付の 12 件です。

### URL からの読み取りと注入

```ts
// frontend/src/guide/scenarioFromUrl.ts
const isScenarioName = (name: string): name is ScenarioName => Object.hasOwn(SCENARIOS, name)

export function readScenario(search: string, enabled: boolean): ScenarioName | null {
  if (!enabled) return null
  const name = new URLSearchParams(search).get('scenario')
  return name !== null && isScenarioName(name) ? name : null
}
```

`Object.hasOwn` を使うので、`toString` や `__proto__` はシナリオ名になりません。

```tsx
// frontend/src/main.tsx
const services = createBrowserServices()
const scenariosEnabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
const scenario = readScenario(window.location.search, scenariosEnabled)
const initialSession = scenario === null ? undefined : prepareScenario(scenario, services)
// …
<App services={services} initialSession={initialSession} />
```

`prepareScenario`（`frontend/src/guide/prepareScenario.ts`）は、シナリオの対局を返し、見本の履歴と設定を保存します。履歴を持たないシナリオでは、手元の記録を消さないように書き込みません。

有効になる条件は次のどちらかです。

- 開発サーバー（`import.meta.env.DEV`）
- ビルド時に `VITE_GUIDE_SCENARIOS=true` を指定した（型は `src/vite-env.d.ts` で宣言）

注意点として、`history` シナリオを開くと、そのブラウザの対局履歴はシナリオの 12 件で上書きされます。

## 3. 撮影（`scripts/guide/capture.ts`）

`npm run guide:capture` で、`tsx` が TypeScript のまま実行します。

1. `GUIDE` から `shot` を持つ手順をすべて集めます。`--only <id>` があれば、その 1 件に絞ります。対象が 0 件ならエラーです。
2. `chromium.launch()` でブラウザを 1 つ起動します。
3. 画像 1 枚ごとにコンテキストを作り直します。`localStorage` の履歴などが次の撮影に残らないようにするためです。
4. 時刻を固定してシナリオを開き、`actions` を実行し、注釈を付けて撮ります。
5. 1 枚が失敗しても残りは撮り、最後に失敗した ID をまとめてエラーにします（終了コード 1）。

```ts
// frontend/scripts/guide/capture.ts
const context = await browser.newContext({
  viewport: { ...GUIDE_VIEWPORT },   // 1440×900
  reducedMotion: 'reduce',
  locale: 'ja-JP',
  timezoneId: 'Asia/Tokyo'
})
// …
context.setDefaultTimeout(TIMEOUT_MS)          // 15 秒
const page = await context.newPage()
await page.clock.setFixedTime(FIXED_TIME)      // 2026-12-10T21:00:00+09:00

const url = new URL('/', BASE_URL)
url.searchParams.set('scenario', shot.scenario)
const response = await page.goto(url.href)
if (!response?.ok()) {
  throw new Error(`${url.href} を開けませんでした（HTTP ${response?.status() ?? '応答なし'}）`)
}
```

操作を実行した後、対象を `Locator` に変換します。

```ts
function toLocator(page: Page, target: GuideTarget): Locator {
  return 'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })
}

// …
// クリックした位置のホバー表示が写らないように、ポインターを画面の隅へ移す
await page.mouse.move(0, 0)
// …
// スクロールする欄の中で隠れている要素（対局履歴の削除ボタンなど）だけを画面に出す。
// 一部でも見えている要素ではスクロールしない（05 章 #19）
for (const { locator } of highlights) {
  if ((await visibleBox(locator)) === null) {
    await locator.scrollIntoViewIfNeeded()
  }
}
```

出力先は `frontend/public/guide/images/<id>.png` です（まず `<id>.new.png` に撮ります。5 章を参照）。使わなくなった画像は自動では消えないので、手で削除します。

1 枚だけ撮り直すときは `npm run guide:capture -- --only <id>` を使います。`npm run guide` は 2 つのコマンドの連結なので、`--only` を渡すときは `guide:capture` を直接呼んでください。

## 4. 注釈（`scripts/guide/highlight.ts`）

注釈は画像処理ではなく、**撮影の直前にページの DOM へ要素を重ねて** 描きます。撮影後に取り除きます。

1. Web フォントの読み込み（`document.fonts.ready`）と 2 フレーム分の描画を待ちます。固定時間の待機はしません。
2. 各対象が表示されるのを待ち、`visibleBox()` で座標を取ります。要素の矩形から、スクロールする欄（`overflow` が `visible` 以外の祖先）と画面の外にはみ出した部分を除いた、実際に見えている範囲です。見えている部分がなければエラーにします。
3. 座標をもとに、赤枠と丸数字の `div` を追加します。
4. もう一度描画を待ち、`page.screenshot({ path, animations: 'disabled' })` で撮ります。
5. `finally` で追加した要素を削除します。

見た目は次のとおりです。

- 赤枠：対象より 4px 外側、`3px solid #EF4444`、角丸 6px、外周に白い影
- 丸数字：直径 26px の赤い円に白い数字、白い縁。枠の左上の角に重ね、画面の左端・上端では内側に寄せる

ネイティブのモーダルダイアログ（`<dialog>.showModal()`）が開いていると、`z-index` を大きくしても注釈が下に隠れます。その場合に備えて、注釈を popover にして top layer に載せます。

```ts
// frontend/scripts/guide/highlight.ts（page.evaluate の中）
const topLayerOpen = document.querySelector(':modal') !== null
// …
if (topLayerOpen) {
  // top layer では position: fixed になるため、ビューポート座標のまま配置する
  container.setAttribute('popover', 'manual')
  // …
}
// …
document.body.appendChild(container)
if (topLayerOpen) container.showPopover()
```

なお、このアプリの `Dialog` コンポーネントは `div` に `role="dialog"` を付けたものなので、通常は popover を使わない側の処理になります。別のプロジェクトで `showModal()` を使う場合に効きます。

## 5. 差分の判定（`scripts/guide/compare.ts`）

文字のアンチエイリアスは実行ごとにわずかに揺れます。そのまま上書きすると、画面が変わっていないのに画像の差分が出ます。そこで、いったん `<id>.new.png` に撮り、前の画像と画素を比べます。

```ts
// frontend/scripts/guide/capture.ts
await capture(browser, shot, fresh)
const same =
  (await exists(path)) &&
  (await countDifferentPixels(browser, path, fresh).catch(/* … */)) <= NOISE_PIXELS
if (same) {
  await rm(fresh)            // 前の画像を残す
  return 'unchanged'
}
await rename(fresh, path)    // 置き換える
return 'updated'
```

- `NOISE_PIXELS` は 100 です。これ以下なら揺れとみなします（1440×900 の約 0.008%。2026-12-17 に 300 から下げました）。
- 画素は R・G・B のどれかが違えば 1 と数えます（透明度は見ません）。R・G・B の差がどれも 2 以下（`CHANNEL_TOLERANCE`）の画素は数えません。
- 画像の大きさが違えば `Number.MAX_SAFE_INTEGER` を返し、必ず置き換えます。
- 小さな変化（数文字の違いなど）が 100 画素以下に収まると、古い画像が残ります。その場合は、前の画像を削除してから撮り直してください。

画像の比較は、画像ライブラリを使わずブラウザの `canvas` で行います。`page.evaluate` には関数ではなく **文字列** を渡しています。`tsx` の変換が関数に補助コード（`__name` など）を差し込むと、ブラウザ側にはその定義がなく動かないためです（コードのコメントは「補助コードを足すと」という表現です）。

```ts
// frontend/scripts/guide/compare.ts
// tsx の変換が関数に補助コードを足すとブラウザ側で動かないため、文字列で渡す
return (await page.evaluate(`(async () => {
  // … 2 枚を canvas に描いて getImageData で比較する
})()`)) as number
```

## 6. Markdown の生成

`scripts/guide/generate-markdown.ts` は、`src/guide/markdown.ts` の `renderGuideMarkdown` を呼んで `docs/manual/README.md` を上書きします。

```ts
// frontend/scripts/guide/generate-markdown.ts
/** docs/manual から見た画像の相対パス */
const IMAGE_BASE = '../../frontend/public/guide/images'
const OUT_DIR = new URL('../../../docs/manual/', import.meta.url)
// …
await writeFile(OUT_FILE, renderGuideMarkdown(GUIDE, IMAGE_BASE), 'utf8')
```

出力の構成は、題名、はじめの文、目次、章ごとの本文です。

```ts
// frontend/src/guide/markdown.ts
guide.sections.map((s) => `- [${s.title}](#${s.id})`).join('\n'),
// …
// 見出しから作られるアンカーは表示先によって違うため、id を明示する
`<a id="${section.id}"></a>`,
`## ${section.title}`,
```

画像のある手順では、画像と注釈の箇条書きを続けて出します。

```ts
`![${shot.alt}](${imageBase}/${shot.id}.png)`,
shot.highlights.map((h) => `- ${circledNumber(h.label)} ${h.caption}`).join('\n')
```

`circledNumber(n)` は `String.fromCodePoint(0x2460 + n - 1)` で ①〜⑳ を返します。生成されたファイルは手で編集しません。

## 7. アプリ内の表示（`GuideDialog.tsx`）

ヘッダー（`components/AppHeader.tsx`）の「遊び方」ボタンで開きます。開閉の状態は `App.tsx` が持ちます。

```tsx
<Button kind="quiet" onClick={() => setGuideOpen(true)}>
  遊び方
</Button>
// …
<GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
```

- `open` が `false` のときは何も描画しません。開き直すと先頭から表示されます。
- 左に目次、右に本文を置きます（幅 719px 以下では目次が上）。目次は `#guide-<章の id>` へのページ内リンクです。
- 画像は `/guide/images/<id>.png` を `loading="lazy"` で読み込み、下に「① 説明」の凡例を出します。
- 本文は `tabIndex={0}` で、キーボードでもスクロールできます。

Esc キーは、背後の画面にある「駒の選択解除」と競合します。そこで、ダイアログを包む `div` の `onKeyDown` で伝播を止めて閉じます。フォーカスがその外にある場合に備え、`App.tsx` 側も `[role="dialog"]` があるときは選択を解除しません。

### 操作動画（`scripts/guide/capture-video.ts`）

動画のあるセクション（`GuideSection.video`）では、見出しの直後に `<figure class="guide__video"><video controls preload="none" src="/guide/videos/<id>.mp4" poster="/guide/images/<poster>.png" aria-label="<題名>">` を置きます。`docs/manual/README.md` では、サムネイル画像から MP4 へのリンクにします。

録画の流れ（フェーズ 3 で、読み上げと効果音が加わりました）:

0. 録画の前に、字幕の文を VOICEVOX（`VOICEVOX_URL`。冥鳴ひまり、ノーマル）で読み上げた音声にする。読みの辞書は `src/guide/pronunciation.ts`。字幕のある手順の待ちは、音声の長さに合わせる。
1. `?scenario=<名前>` で開き、`recordVideo`（1280×800）で録画する。仮想カーソルと波紋を重ね、手順ごとにキーフレームを撮る。
2. 録画の先頭の目印（画面全体が一瞬緑）より前を切り落とし、FFmpeg で H.264（CRF 28）の MP4 に変換する。
   このとき、読み上げと効果音（FFmpeg で合成）を、録画開始の目印で測ったずれを補正して混ぜ、loudnorm（2 パス）で -16 LUFS にそろえて、AAC の音声として入れる。
3. `ffprobe` で大きさと長さ（3〜40 秒）を検査する。
4. 字幕（`narration`）とチャプターから、`<id>.ja.vtt`、`<id>.chapters.vtt`、MP4 のチャプター、`frontend/src/guide/videoTimeline.json` を書き出す。字幕は手順の開始から次の手順の開始まで表示し、字幕のある手順は読み終える時間だけ待ちを延ばす。
5. 定義のハッシュと前回のキーフレームを比べ、同じなら動画を書き換えない（動画はバイト列が毎回変わるため、出力の比較では判定できない。[05 の 20](05-pitfalls.md#p20)）。

`npm run guide` は、撮影 → 録画 → Markdown の順に実行します。1 本だけなら `npm run guide:video -- --only <id>` です。

## 8. テスト

### Vitest（`npm run test`）

| ファイル | 保証すること |
| --- | --- |
| `content.test.ts` | 8 章がそろっている。章の `id` と画像の `id` が一意。シナリオ名が `SCENARIOS` にある。番号が 1 からの連番で、1 件以上ある。`caption`・`alt`・見出し・本文が空でない |
| `targets.test.tsx` | 各画像の操作対象と注釈対象が、シナリオの画面上でちょうど 1 つの要素に定まる |
| `markdown.test.ts` | 出力の形式と、すべての画像の参照 |
| `scenarios.test.ts` | 各シナリオの局面が意図どおり（王手、詰み、千日手、履歴 12 件など） |
| `scenarioFromUrl.test.ts` | 読み取り、無効なとき、不明な名前 |
| `GuideDialog.test.tsx` | 目次・章・手順・画像・凡例の表示、「閉じる」と Esc |

`targets.test.tsx` は、ブラウザを起動せずに「画面を変えたら注釈対象が見つからなくなった」ことを検出できるので、再現するときにおすすめです。ただし jsdom 上の確認なので、表示位置や重なりは分かりません。

```tsx
// frontend/src/guide/targets.test.tsx
for (const { target } of shot.highlights) {
  expect(find(target), JSON.stringify(target)).toHaveLength(1)
}
```

### E2E（`e2e/guide.spec.ts`）

- 開閉：「閉じる」や Esc で閉じても駒の選択が残る。開き直すと先頭から表示する
- 目次と画像：目次が全章そろい、押すとその章へスクロールする。画像の枚数が `GUIDE` と一致し、すべて読み込まれ、代替テキストがある
- 操作動画：「遊び方」に 3 本あり、アクセシブル名・`src`・`poster` が決まっている。各動画は `load()` でメタデータが読み込まれ、長さが 3〜40 秒。字幕が読み込めて、チャプターの一覧のボタンの数が `chapters.vtt` と同じで、押すとその位置へ移る
- シナリオ：全シナリオがエラーなく開き、意図した画面になる。不明な名前では通常の画面になる

画像の読み込みを確かめるため、`shot` を追加した PR には、手元で撮った新しい画像もコミットします。ないと、PR を作った直後の CI が失敗します。

手元では次で実行します。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run test:e2e"
```

## 9. CI での自動更新（`update-guide.yml`）

### 起動条件と権限

```yaml
# .github/workflows/update-guide.yml
on:
  push:
    branches: ['release/**']
  pull_request:
    types: [opened, synchronize, reopened, labeled]

permissions:
  contents: write
```

撮るのは、リリースの準備（`release/*` への push）と、ラベル「撮り直し」の付いた PR だけです（[決まり](../release.md#ガイドの撮り直し)）。ほかの PR では、ジョブの `if` で外れて「スキップ」になります。

同じブランチに新しい push があれば、実行中の撮影は中止します。`concurrency` はジョブに付けています。ワークフロー全体に付けると、ほかのラベルを付けただけで、撮影中の実行が止まるためです。

### fork と bot の除外

```yaml
    if: >-
      github.actor != 'github-actions[bot]' &&
      (
        (github.event_name == 'push' && !github.event.deleted) ||
        (
          github.event_name == 'pull_request' &&
          github.event.pull_request.head.repo.full_name == github.repository &&
          !startsWith(github.head_ref, 'release/') &&
          contains(github.event.pull_request.labels.*.name, '撮り直し') &&
          (github.event.action != 'labeled' || github.event.label.name == '撮り直し')
        )
      )
```

- fork からの PR は `GITHUB_TOKEN` が読み取り専用で push できないため、対象外です。
- 自分のコミットで再び動かないように、bot を除外します。

ブランチ名は信頼できない入力なので、`run:` に直接埋め込まず、環境変数 `TARGET_BRANCH` で渡します。

### ステップ

1. 撮るブランチを checkout する（`ref: ${{ env.TARGET_BRANCH }}`）
2. Node.js 26.15.0 を用意し、`npm ci`
3. `npm run guide:plan` で、入力の指紋が変わった画像と動画の数を数える（#66）。どちらも 0 なら、手順 4〜8 を省いて Markdown だけを作り直す
4. apt のキャッシュを設定し、`actions/cache`（キー `guide-ffmpeg-<ImageOS>-<ImageVersion>`）でブラウザと `.deb` を復元する
5. `npx playwright install --with-deps chromium`
6. FFmpeg を apt で導入する（かかった秒数をログに出す）
7. `VITE_GUIDE_SCENARIOS: 'true'` で `npm run build`
8. `vite preview` を起動し、応答を最大 60 回（1 秒間隔）確かめてから `npm run guide`（撮影 → 録画 → Markdown。指紋が同じ画像・動画は撮らない）
9. 差分があればコミットして push する

ジョブには `timeout-minutes: 20` があります。撮影や録画が 1 件でも失敗すると手順 8 が失敗し、コミットはされません。

撮るものが 0 のときは、ジョブ全体が約 50 秒で終わります（全数を撮ると 255 枚で約 3 分半）。指紋の中身は `scripts/guide/README.md` の「入力が変わった画像・動画だけを撮る」にあります。

### 全数撮影（`guide-full-capture.yml`、手動）

指紋に入らない変化（撮影の環境、ブラウザの描画、指紋の作り方の漏れ）に備え、Actions の画面から手動で実行すると、main で全数を撮り直します（週 1 回の自動実行は 2026-12-25 にやめました）。差分が無ければ概要に「指紋の漏れなし」と出して終わります。差分があれば撮り直した画像をブランチに push し、Issue を作ります。Actions から PR を作る設定はリポジトリで無効のため、PR ではなく Issue で知らせます。

```bash
git add frontend/public/guide/images frontend/public/guide/videos frontend/src/guide/videoTimeline.json frontend/scripts/guide/keyframes docs/manual
if git diff --cached --quiet; then
  echo "ガイドに差分はありませんでした。"
else
  MESSAGE="docs: 遊び方ガイドのスクリーンショットと動画を更新"
  # [skip ci]: このコミットで CI や Update Guide を再び起動しない。
  # release/* には付けない。先頭のコミットに付いていると、このあと作る main への PR で CI が動かない
  case "${TARGET_BRANCH}" in
    release/*) ;;
    *) MESSAGE="${MESSAGE} [skip ci]" ;;
  esac
  git commit -m "${MESSAGE}"
  git push origin "HEAD:${TARGET_BRANCH}"
fi
```

差分がなければ、ログを出すだけで成功します。

### 二重起動の防止と注意点

二重起動は次の 3 つで防いでいます。

1. コミットメッセージの `[skip ci]`
2. 各ジョブの `github.actor != 'github-actions[bot]'` という条件（`ci.yml` の `test`、`e2e-shard`、`e2e`、`docker` にもある）
3. `GITHUB_TOKEN` による push は、ワークフローを自動では起動しないという GitHub の仕様（ただし PR の実行は承認待ちとして作られることがあり、このリポジトリでも `[skip ci]` を付ける前は承認待ち・失敗の実行が残った。詳しくは [05 の 14](05-pitfalls.md#p14)）

そのため、bot のコミットが PR の最新になると、必須チェックが待機のままになることがあります。その場合は、手元から空でないコミットを追加してください（`scripts/guide/README.md`）。

`ci.yml` の E2E は、ブラウザ 3 種（chromium / firefox / webkit）× 3 分割の 9 ジョブ（`e2e-shard`）で動き、`e2e` ジョブが結果をまとめます。`e2e-shard` も `VITE_GUIDE_SCENARIOS=true` でビルドします。必須チェックの名前を分割の数に依存させないための構成です。
