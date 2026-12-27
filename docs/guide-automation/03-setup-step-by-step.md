# 新しいプロジェクトに導入する手順

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

このリポジトリの「遊び方ガイドの自動生成」を、別のプロジェクトでゼロから組み立てる手順です。上から順に進めてください。

コード例は、このリポジトリの実物を最小限に簡略化したものです（手順 11・12 のワークフローは実物の引用です）。完全版は各ステップに書いたパスのファイルを見てください。

## 全体像とディレクトリ構成

1 つの内容定義（`content.ts`）から、次の 3 つを作ります。

- アプリ内の「遊び方」ダイアログ（任意）
- `docs/manual/README.md`
- 赤枠と丸数字の付いたスクリーンショット

アプリは `frontend/` に置き、リポジトリ直下に `docker-compose.yml` と `docs/` がある構成を前提にします。

```text
.
├── .claude/skills/generate-manual/SKILL.md
├── .github/workflows/{ci.yml, update-guide.yml}
├── docker-compose.yml
├── docs/manual/README.md          # 自動生成（手で編集しない）
└── frontend/
    ├── e2e/guide.spec.ts
    ├── public/guide/images/*.png  # 自動生成
    ├── scripts/guide/{capture,highlight,compare,generate-markdown}.ts
    └── src/guide/{types,content,markdown,scenarios,scenarioFromUrl}.ts
```

## 手順 0. 前提

**目的**: 必要な道具と GitHub の設定をそろえます。

**必要なもの**

| 項目 | このリポジトリの値 |
|---|---|
| Node.js | `>=26.15.0`（`package.json` の `engines`。CI は `26.15.0`） |
| Docker / Docker Compose | 撮影を手元で行うために使う |
| 構成 | React + TypeScript + Vite。`package.json` に `"type": "module"` |
| GitHub | リポジトリと GitHub Actions |

`"type": "module"` は、手順 6 のスクリプトで top-level `await` を使うために必要です。

**GitHub Actions の権限**

`update-guide.yml` は PR のブランチに push するので、書き込み権限が必要です。このリポジトリでは、ワークフロー内の次の指定で権限を与えています。

```yaml
permissions:
  contents: write
```

このリポジトリの既定の権限（Settings → Actions → General → Workflow permissions）は **Read** のままで、push に成功しています。ワークフローで `permissions` を指定すれば足りるためです。組織の方針で書き込みが禁止されているなどの理由で push が 403 になる場合は、この設定を「Read and write permissions」に変えてください。

**確認方法**

```bash
node -v            # v26.15.0 以上
docker-compose version
```

## 手順 1. 依存の追加

**目的**: 撮影ライブラリと、TypeScript のスクリプトを直接実行する `tsx` を入れます。

**変えるファイル**: `frontend/package.json`、`frontend/package-lock.json`、`frontend/.gitignore`

```bash
cd frontend
npm install --save-dev --save-exact playwright@1.66.0 @playwright/test@1.66.0 tsx@4.23.15
```

テスト（手順 10）には `vitest` も使います（このリポジトリは `vitest@5.1.2`、`jsdom@31.1.0`、`@testing-library/*`）。

**バージョンを固定する理由**

- Playwright は、ライブラリのバージョンごとに使うブラウザが決まっています。撮影コンテナのイメージ（手順 9 の `v1.66.0-noble`）と `package.json` の `playwright` がずれると、ブラウザが見つからず起動に失敗します。
- ブラウザが変わると文字の描き方が変わり、画像に差分が出ます。

`.gitignore` に E2E の出力を追加します。

```gitignore
# Playwright の E2E テストの結果
test-results
playwright-report
```

型チェックの対象にスクリプトを含めます（`frontend/tsconfig.node.json`）。

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023", "DOM"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "types": ["node"],
    "skipLibCheck": true,
    "noEmit": true,
    "strict": true
  },
  "include": ["vite.config.ts", "playwright.config.ts", "scripts", "e2e"]
}
```

`lib` の `DOM` は、`page.evaluate` に書くブラウザ側のコードのために必要です。

Docker の `frontend` サービスが `node_modules` をボリュームに持っている場合は、`docker-compose up -d --build -V` で作り直します。

**確認方法**

```bash
npx tsx --version        # tsx v4.23.15 と Node のバージョンが表示される
npx playwright --version # Version 1.66.0
```

## 手順 2. 内容定義の型を作る

**目的**: ガイドの内容を型で表します。撮影・Markdown・画面表示がこの型を共有します。

**作るファイル**: `frontend/src/guide/types.ts`

```ts
/** 撮影用に画面を再現するシナリオの名前 */
export type ScenarioName = 'start' | 'playing'

/** 画面上の要素の指定。getByRole か CSS セレクタで解決する */
export type GuideTarget =
  | { role: 'button' | 'dialog' | 'region'; name: string; exact?: boolean }
  | { css: string }

export interface GuideHighlight {
  target: GuideTarget
  label: number // 丸数字（1 から）
  caption: string // 凡例の説明
}

/** 撮影前に行う操作 */
export type GuideAction = { type: 'click'; target: GuideTarget } | { type: 'press'; key: string }

export interface GuideShot {
  id: string // 画像ファイル名（拡張子なし）
  scenario: ScenarioName
  actions?: GuideAction[]
  highlights: GuideHighlight[]
  alt: string
}

export interface GuideStep {
  title: string
  body: string[]
  shot?: GuideShot
}

export interface GuideSection {
  id: string
  title: string
  intro?: string
  steps: GuideStep[]
}

export interface Guide {
  title: string
  intro: string
  sections: GuideSection[]
}

/** 撮影時の画面サイズ（すべての画像で共通） */
export const GUIDE_VIEWPORT = { width: 1440, height: 900 } as const

/** アプリから見た画像の URL（public/guide/images） */
export const GUIDE_IMAGE_URL_BASE = '/guide/images'
```

このファイルと `content.ts`、`markdown.ts` は、Node 上のスクリプトからも読み込みます。CSS や画像の `import`、`import.meta.env`、`window` は書かないでください。

**確認方法**

```bash
npm run type-check   # "type-check": "tsc -b --noEmit"。エラーなく終了する
```

## 手順 3. 撮影用シナリオの仕組み

**目的**: `?scenario=<名前>` を付けて開くと、撮影したい画面の状態がすぐ再現されるようにします。何手も操作してから撮る必要がなくなり、撮影が安定します。

**作るファイル**: `frontend/src/guide/scenarios.ts`、`frontend/src/guide/scenarioFromUrl.ts`
**変えるファイル**: `frontend/src/main.tsx`、`frontend/src/vite-env.d.ts`、アプリのルートコンポーネント

`scenarios.ts`（状態は手で組み立てず、実際の操作を reducer に通して作ります）:

```ts
import { createInitialState, reducer, type State } from '../domain/app' // アプリに合わせる
import type { ScenarioName } from './types'

export const SCENARIOS: Record<ScenarioName, () => State> = {
  start: () => createInitialState(),
  playing: () => reducer(createInitialState(), { type: 'START' })
}
```

このリポジトリの実物は `{ game, history }` を返し、対局履歴の画面も再現できます。また、指せない手を指定したら例外にして、間違った局面を撮らないようにしています。

`scenarioFromUrl.ts`:

```ts
import { SCENARIOS } from './scenarios'
import type { ScenarioName } from './types'

const isScenarioName = (name: string): name is ScenarioName => Object.hasOwn(SCENARIOS, name)

/** URL の ?scenario=<名前> を読む。無効な環境や不明な名前なら null */
export function readScenario(search: string, enabled: boolean): ScenarioName | null {
  if (!enabled) return null
  const name = new URLSearchParams(search).get('scenario')
  return name !== null && isScenarioName(name) ? name : null
}
```

`Object.hasOwn` を使うのは、`?scenario=toString` や `__proto__` を受け付けないためです。

`main.tsx`:

```tsx
function scenarioState() {
  const enabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
  const name = readScenario(window.location.search, enabled)
  return name === null ? undefined : SCENARIOS[name]()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialState={scenarioState()} />
  </StrictMode>
)
```

ルートコンポーネントは、開始状態を props で受け取れるようにします。

```tsx
const [state, dispatch] = useReducer(reducer, initialState, (s) => s ?? createInitialState())
```

`vite-env.d.ts`:

```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' なら、本番ビルドでも ?scenario=<名前> を使える（ガイドの撮影用） */
  readonly VITE_GUIDE_SCENARIOS?: string
}
```

**本番で無効にする理由**: 有効なままだと、利用者が URL を変えるだけで任意の状態を作れます。このリポジトリのシナリオは対局履歴を `localStorage` に書き込むものもあるので、利用者の記録が上書きされます。有効になるのは開発サーバー（`DEV`）と、`VITE_GUIDE_SCENARIOS=true` を付けてビルドした場合だけです。`VITE_` で始まる環境変数は**ビルド時**に埋め込まれるので、起動時に指定しても効きません。

**確認方法**

```bash
npm run dev
```

`http://localhost:8080/?scenario=playing` を開くと、指定した状態の画面になります。`?scenario=unknown` では通常の画面になります。

## 手順 4. 内容定義を書く

**目的**: ガイドの文章と撮影の指示を 1 か所にまとめます。最初は 1 セクション 1 枚で、仕組みが通ることを確かめます。

**作るファイル**: `frontend/src/guide/content.ts`

```ts
import type { Guide } from './types'

export const GUIDE: Guide = {
  title: 'シンプル将棋の遊び方',
  intro: 'このガイドでは、対局の始め方を説明します。',
  sections: [
    {
      id: 'start',
      title: '対局を始める',
      steps: [
        {
          title: '開始ダイアログから始める',
          body: ['アプリを開くと「対局を始めますか？」と表示されます。'],
          shot: {
            id: 'start-dialog',
            scenario: 'start',
            alt: '対局を始めるかを確認するダイアログ',
            highlights: [
              {
                target: { css: '[role="dialog"] [data-kind="primary"]' },
                label: 1,
                caption: '対局を始める'
              },
              {
                target: { role: 'button', name: 'キャンセル', exact: true },
                label: 2,
                caption: 'ダイアログを閉じて、まだ始めない'
              }
            ]
          }
        }
      ]
    }
  ]
}
```

書くときの決まり:

- `target` は `{ role, name }` を優先し、指定できないときだけ `{ css }` を使います。
- 1 つの `target` は、画面上の 1 要素だけに当たるようにします。
- `shot.id` は画像のファイル名になるので、重複させません。
- `label` は 1 からの連番にします。

**確認方法**

```bash
npm run type-check
```

## 手順 5. 撮影スクリプト

**目的**: 内容定義を読み、シナリオを開いて操作し、赤枠と丸数字を付けて撮影します。

**作るファイル**: `frontend/scripts/guide/` の `capture.ts`、`highlight.ts`、`compare.ts`

`highlight.ts`（要素の座標を取り、枠と番号を重ねて撮り、後で取り除きます）:

```ts
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Locator, Page } from 'playwright'

/** Web フォントの読み込みと 2 フレームの描画を待つ（固定時間の待機はしない） */
async function waitForRender(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    )
  })
}

export async function captureWithAnnotations(
  page: Page,
  highlights: { locator: Locator; label: number }[],
  path: string
): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await waitForRender(page)

  const items = []
  for (const { locator, label } of highlights) {
    await locator.waitFor({ state: 'visible' })
    const box = await locator.boundingBox()
    if (!box) throw new Error(`番号 ${label} の座標を取得できませんでした`)
    items.push({ ...box, label })
  }

  await page.evaluate((items) => {
    const container = document.createElement('div')
    container.id = '__guide_annotation_overlay__'
    container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
    for (const item of items) {
      const left = item.x - 4
      const top = item.y - 4
      const frame = document.createElement('div')
      frame.style.cssText = `position:absolute;box-sizing:border-box;border:3px solid #EF4444;
        border-radius:6px;left:${left}px;top:${top}px;
        width:${item.width + 8}px;height:${item.height + 8}px`
      const badge = document.createElement('div')
      badge.textContent = String(item.label)
      // 画面の端でも丸数字が切れないように、位置を画面内に収める
      badge.style.cssText = `position:absolute;width:26px;height:26px;border-radius:9999px;
        background:#EF4444;color:#FFF;font:700 14px/26px sans-serif;text-align:center;
        left:${Math.max(2, left - 13)}px;top:${Math.max(2, top - 13)}px`
      container.append(frame, badge)
    }
    document.body.appendChild(container)
  }, items)

  await waitForRender(page)
  await page.screenshot({ path, animations: 'disabled' })
  await page.evaluate(() => document.getElementById('__guide_annotation_overlay__')?.remove())
}
```

この簡略版は、`<dialog>.showModal()` などの top layer より下に注釈が描かれます。ネイティブの modal を使うアプリでは、注釈を popover にする実物の `highlight.ts` を使ってください。

`compare.ts`（撮り直した画像が前の画像とほぼ同じかを調べます）:

```ts
import { readFile } from 'node:fs/promises'
import type { Browser } from 'playwright'

/** これ以下の画素数の違いは描画の揺れとみなす（1440×900 の約 0.02%） */
export const NOISE_PIXELS = 300

export async function countDifferentPixels(
  browser: Browser,
  pathA: string,
  pathB: string
): Promise<number> {
  const toUrl = async (path: string) =>
    `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  const [urlA, urlB] = await Promise.all([toUrl(pathA), toUrl(pathB)])
  const page = await browser.newPage()
  try {
    // tsx の変換が関数に補助コードを足すとブラウザ側で動かないため、文字列で渡す
    return (await page.evaluate(`(async () => {
      const load = (src) => new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = src
      })
      const [a, b] = await Promise.all([load(${JSON.stringify(urlA)}), load(${JSON.stringify(urlB)})])
      if (a.width !== b.width || a.height !== b.height) return Number.MAX_SAFE_INTEGER
      const pixels = (image) => {
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      const dataA = pixels(a)
      const dataB = pixels(b)
      let count = 0
      for (let i = 0; i < dataA.length; i += 4) {
        if (dataA[i] !== dataB[i] || dataA[i + 1] !== dataB[i + 1] || dataA[i + 2] !== dataB[i + 2]) count++
      }
      return count
    })()`)) as number
  } finally {
    await page.close()
  }
}
```

画像比較のライブラリを足さず、撮影に使うブラウザの canvas で比べています。

`capture.ts`:

```ts
import { access, rename, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, type Browser, type Page } from 'playwright'
import { GUIDE } from '../../src/guide/content'
import { GUIDE_VIEWPORT, type GuideShot, type GuideTarget } from '../../src/guide/types'
import { countDifferentPixels, NOISE_PIXELS } from './compare'
import { captureWithAnnotations } from './highlight'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:8080'
const OUT_DIR = fileURLToPath(new URL('../../public/guide/images/', import.meta.url))
const FIXED_TIME = new Date('2026-12-10T21:00:00+09:00')

const toLocator = (page: Page, target: GuideTarget) =>
  'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })

async function capture(browser: Browser, shot: GuideShot, path: string): Promise<void> {
  // 保存内容が次の撮影に残らないよう、1 枚ごとにコンテキストを作り直す
  const context = await browser.newContext({
    viewport: { ...GUIDE_VIEWPORT },
    reducedMotion: 'reduce',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo'
  })
  try {
    context.setDefaultTimeout(15_000)
    const page = await context.newPage()
    await page.clock.setFixedTime(FIXED_TIME)

    const url = new URL('/', BASE_URL)
    url.searchParams.set('scenario', shot.scenario)
    const response = await page.goto(url.href)
    if (!response?.ok()) throw new Error(`${url.href} を開けませんでした`)

    for (const action of shot.actions ?? []) {
      if (action.type === 'click') await toLocator(page, action.target).click()
      else await page.keyboard.press(action.key)
    }
    await page.mouse.move(0, 0) // ホバー表示が写らないようにする

    const highlights = shot.highlights.map(({ target, label }) => ({
      locator: toLocator(page, target),
      label
    }))
    // 簡略版。欄より長い要素がある画面では、05 章 #19 の visibleBox で
    // 「見えていない対象だけスクロールする」「見えている範囲に枠を付ける」にする
    for (const { locator } of highlights) await locator.scrollIntoViewIfNeeded()

    await captureWithAnnotations(page, highlights, path)
  } finally {
    await context.close()
  }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false
  )

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' } } })
  const shots = GUIDE.sections
    .flatMap((section) => section.steps)
    .flatMap((step) => (step.shot ? [step.shot] : []))
    .filter((shot) => values.only === undefined || shot.id === values.only)
  if (shots.length === 0) throw new Error('撮影対象がありません')

  const browser = await chromium.launch()
  try {
    for (const shot of shots) {
      const path = `${OUT_DIR}${shot.id}.png`
      const fresh = `${OUT_DIR}${shot.id}.new.png`
      await capture(browser, shot, fresh)
      const same =
        (await exists(path)) &&
        (await countDifferentPixels(browser, path, fresh)) <= NOISE_PIXELS
      if (same) await rm(fresh)
      else await rename(fresh, path)
      console.log(`${same ? '同じ' : '更新'} ${shot.id}`)
    }
  } finally {
    await browser.close()
  }
  console.log(`撮影: ${shots.length}/${shots.length} 枚（出力先 ${OUT_DIR}）`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
```

実物は、1 枚が失敗しても残りを撮り、最後に失敗した `id` をまとめて報告します。

**撮影を安定させている点**（省略しないでください）

| 指定 | 防ぐもの |
|---|---|
| `page.clock.setFixedTime` | 時刻表示の差分 |
| `viewport`・`locale`・`timezoneId` の固定 | 環境ごとのレイアウトや表記の差 |
| `reducedMotion: 'reduce'`、`animations: 'disabled'` | アニメーション途中の撮影 |
| `document.fonts.ready` を待つ | フォント差し替え前の撮影 |
| 1 枚ごとの新しいコンテキスト | 前の撮影の保存内容の混入 |
| `NOISE_PIXELS` 以下は置き換えない | 意味のない画像の差分コミット |

**確認方法**（開発サーバーを起動した状態で実行します。手元で直接実行する場合は先に `npx playwright install chromium` が必要です）

```bash
npx tsx scripts/guide/capture.ts
```

期待される出力:

```text
更新 start-dialog
撮影: 1/1 枚（出力先 …/frontend/public/guide/images/）
```

もう一度実行すると `同じ start-dialog` になります。生成した画像を開き、赤枠と丸数字の位置を確認してください。

## 手順 6. Markdown の生成

**目的**: 同じ内容定義から `docs/manual/README.md` を書き出します。

**作るファイル**: `frontend/src/guide/markdown.ts`、`frontend/scripts/guide/generate-markdown.ts`

`markdown.ts`:

```ts
import type { Guide, GuideStep } from './types'

/** 1 → ①（20 まで） */
export function circledNumber(n: number): string {
  return String.fromCodePoint(0x2460 + n - 1)
}

function stepBlocks({ title, body, shot }: GuideStep, imageBase: string): string[] {
  const blocks = [`### ${title}`, ...body]
  if (shot) {
    blocks.push(
      `![${shot.alt}](${imageBase}/${shot.id}.png)`,
      shot.highlights.map((h) => `- ${circledNumber(h.label)} ${h.caption}`).join('\n')
    )
  }
  return blocks
}

export function renderGuideMarkdown(guide: Guide, imageBase: string): string {
  const blocks = [
    `# ${guide.title}`,
    guide.intro,
    '## 目次',
    guide.sections.map((s) => `- [${s.title}](#${s.id})`).join('\n'),
    ...guide.sections.flatMap((section) => [
      // 見出しから作られるアンカーは表示先によって違うため、id を明示する
      `<a id="${section.id}"></a>`,
      `## ${section.title}`,
      ...(section.intro ? [section.intro] : []),
      ...section.steps.flatMap((step) => stepBlocks(step, imageBase))
    ])
  ]
  return `${blocks.join('\n\n')}\n`
}
```

`generate-markdown.ts`:

```ts
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { GUIDE } from '../../src/guide/content'
import { renderGuideMarkdown } from '../../src/guide/markdown'

/** docs/manual から見た画像の相対パス */
const IMAGE_BASE = '../../frontend/public/guide/images'
const OUT_DIR = new URL('../../../docs/manual/', import.meta.url)
const OUT_FILE = new URL('README.md', OUT_DIR)

await mkdir(OUT_DIR, { recursive: true })
await writeFile(OUT_FILE, renderGuideMarkdown(GUIDE, IMAGE_BASE), 'utf8')
console.log(`生成: ${fileURLToPath(OUT_FILE)}`)
```

ディレクトリ構成を変える場合は、`IMAGE_BASE` と `OUT_DIR` の相対パスを合わせて直します。

**確認方法**

```bash
npx tsx scripts/guide/generate-markdown.ts
```

`生成: …/docs/manual/README.md` と表示され、Markdown のプレビューで画像が表示されます。

## 手順 7. アプリ内表示（任意）

**目的**: アプリの「遊び方」ボタンから、同じ内容を表示します。

**作るファイル**: `frontend/src/guide/GuideDialog.tsx`（と `GuideDialog.css`）
**変えるファイル**: ボタンを置くコンポーネント（このリポジトリでは `src/components/AppHeader.tsx`）

```tsx
import { GUIDE } from './content'
import { circledNumber } from './markdown'
import { GUIDE_IMAGE_URL_BASE } from './types'

export function GuideDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="遊び方">
      <button onClick={onClose}>閉じる</button>
      {GUIDE.sections.map((section) => (
        <section key={section.id} id={`guide-${section.id}`}>
          <h3>{section.title}</h3>
          {section.steps.map((step) => (
            <div key={step.title}>
              <h4>{step.title}</h4>
              {step.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {step.shot && (
                <figure>
                  <img
                    src={`${GUIDE_IMAGE_URL_BASE}/${step.shot.id}.png`}
                    alt={step.shot.alt}
                    loading="lazy"
                  />
                  <ul>
                    {step.shot.highlights.map((h) => (
                      <li key={h.label}>{`${circledNumber(h.label)} ${h.caption}`}</li>
                    ))}
                  </ul>
                </figure>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
```

画像は `public/` に置くので、Vite が `/guide/images/<id>.png` としてそのまま配信します。実物は、目次、アプリ共通の `Dialog`、Esc キーで閉じる処理（背後の画面に Esc を伝えない）も持っています。

**確認方法**: 「遊び方」ボタンを押し、文章・画像・凡例が表示されることを確認します。

## 手順 8. npm スクリプト

**目的**: 撮影と生成を短いコマンドで実行できるようにします。

**変えるファイル**: `frontend/package.json`

```json
{
  "scripts": {
    "guide:capture": "tsx scripts/guide/capture.ts",
    "guide:markdown": "tsx scripts/guide/generate-markdown.ts",
    "guide": "npm run guide:capture && npm run guide:markdown",
    "test:e2e": "playwright test"
  }
}
```

撮影が失敗すると、`&&` により Markdown の生成は実行されません。

**確認方法**

```bash
npm run guide
npm run guide:capture -- --only start-dialog   # 1 枚だけ撮る
```

## 手順 9. Docker Compose の guide サービス

**目的**: 手元の OS に依存せず、Playwright 公式イメージの中で撮影します。

**変えるファイル**: `docker-compose.yml`、`frontend/vite.config.ts`

```yaml
services:
  frontend:
    build:
      context: ./frontend
      target: development
    ports:
      - "8080:8080"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    command: npm run dev

  # 撮影用（通常の `docker-compose up` では起動しない）
  guide:
    image: mcr.microsoft.com/playwright:v1.66.0-noble
    profiles: ["guide"]
    working_dir: /app/frontend
    volumes:
      # docs/manual にも書き出すため、リポジトリ全体をマウントする
      - .:/app
      # node_modules はホストや frontend サービスと共有しない
      - guide_node_modules:/app/frontend/node_modules
    environment:
      - BASE_URL=http://frontend:8080
    depends_on:
      - frontend
    # Chromium を安定して動かすための Playwright 推奨設定
    init: true
    ipc: host
    command: sh -c "npm ci && npm run guide"

volumes:
  guide_node_modules:
```

`frontend` サービスは、開発用の Dockerfile ステージ（`node:26.15.0-alpine`、`CMD ["npm", "run", "dev"]`）を使っています。`package.json` の `dev` は `vite --host 0.0.0.0 --port 8080` です。

`vite.config.ts`:

```ts
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 8080,
    // guide コンテナから http://frontend:8080 で開くため
    allowedHosts: ['frontend'],
    watch: { usePolling: true }
  }
})
```

| 設定 | 理由 |
|---|---|
| `allowedHosts: ['frontend']` | Vite は知らないホスト名からのアクセスを拒否する。コンテナ間では `localhost` ではなくサービス名で接続する |
| `BASE_URL` | `guide` コンテナから見た接続先 |
| `profiles: ["guide"]` | 普段の `up` で撮影コンテナが起動しないようにする |
| `.:/app` | `frontend` サービスは `./frontend` しかマウントしないため、`docs/manual/` へ書けない |

**確認方法**（リポジトリ直下で実行します）

```bash
docker-compose up -d
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

期待される出力（最後の部分）:

```text
撮影: 1/1 枚（出力先 /app/frontend/public/guide/images/）
生成: /app/docs/manual/README.md
```

`depends_on` は開発サーバーの準備完了までは待ちません。接続に失敗した場合は、`docker-compose logs -f frontend` で起動を確認してから再実行してください。

## 手順 10. テスト

**目的**: 内容定義の間違いを、撮影する前に見つけます。仕様のテストを先に書き、失敗を確認してから実装すると安全です。

**作るファイル**: `frontend/src/guide/content.test.ts`、`frontend/e2e/guide.spec.ts`、`frontend/playwright.config.ts`
**変えるファイル**: `frontend/vite.config.ts`（Vitest の対象を `src/` に限定し、E2E を拾わないようにする）

```ts
// vite.config.ts（先頭に /// <reference types="vitest/config" />）
test: {
  globals: true,
  environment: 'jsdom',
  include: ['src/**/*.test.{ts,tsx}']
}
```

`content.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { SCENARIOS } from './scenarios'

const shots = GUIDE.sections
  .flatMap((section) => section.steps)
  .flatMap((step) => (step.shot ? [step.shot] : []))

describe('GUIDE', () => {
  it('shot の id が一意', () => {
    const ids = shots.map((shot) => shot.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('scenario が SCENARIOS にあり、番号が 1 からの連番', () => {
    for (const shot of shots) {
      expect(Object.keys(SCENARIOS)).toContain(shot.scenario)
      expect(shot.highlights.map((h) => h.label)).toEqual(shot.highlights.map((_, i) => i + 1))
    }
  })
})
```

このリポジトリには、ほかに次のテストがあります。特に `targets.test.tsx` は、画面の文言を変えて注釈対象が見つからなくなったことを、ブラウザなしで検出できます。

| ファイル | 確かめること |
|---|---|
| `src/guide/targets.test.tsx` | 全 shot の操作対象・注釈対象が、画面上の 1 要素に定まる |
| `src/guide/scenarios.test.ts` | 各シナリオが意図した状態になる |
| `src/guide/scenarioFromUrl.test.ts` | 無効時・不明な名前は `null` |
| `src/guide/markdown.test.ts` | 出力の形と画像の参照 |
| `src/guide/GuideDialog.test.tsx` | ダイアログの表示と開閉 |

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: process.env.CI ? undefined : 2, // 手元の負荷を抑える
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } }
  ]
})
```

`e2e/guide.spec.ts`（画像の枚数は**内容定義から数えます**）:

```ts
import { expect, test } from '@playwright/test'
import { GUIDE } from '../src/guide/content'

test('すべての画像が読み込まれる', async ({ page }) => {
  await page.goto('/?scenario=playing')
  await page.getByRole('button', { name: '遊び方', exact: true }).click()
  const images = page.getByRole('dialog', { name: '遊び方' }).locator('img')
  const shotCount = GUIDE.sections
    .flatMap((section) => section.steps)
    .filter((step) => step.shot).length
  await expect(images).toHaveCount(shotCount)
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(0)
  }
})
```

枚数を数値で書くと、ガイドに画像を 1 枚足しただけで失敗します。このリポジトリでは、実際に `16` と書いていたテストが、17 枚になった PR で失敗しました。

アプリ内表示（手順 7）を作らない場合、この E2E は不要です。

**確認方法**

```bash
npm run test
npm run test:e2e -- --project=chromium --workers=1
```

どちらも失敗が 0 件になります。2 つ目は開発サーバーの起動が必要です。

## 手順 11. GitHub Actions（Update Guide）

**目的**: PR で画面のコードが変わったら、CI が撮り直して PR のブランチにコミットします。

**作るファイル**: `.github/workflows/update-guide.yml`

このリポジトリの全文です。

```yaml
# 遊び方ガイドのスクリーンショットと docs/manual/README.md を撮り直し、差分を PR ブランチへコミットする。
# 元になる定義: docs/ai-ui-workflow/reference/workflows/update-manual-screenshots.yml
name: Update Guide

on:
  pull_request:
    paths:
      - 'frontend/src/**'
      - 'frontend/scripts/guide/**'
      - '!frontend/src/**/*.test.ts'
      - '!frontend/src/**/*.test.tsx'
      - '!frontend/src/test/**'
      - '!frontend/scripts/guide/**/*.test.ts'
    types: [opened, synchronize, reopened]

concurrency:
  group: update-guide-${{ github.head_ref }}
  cancel-in-progress: true

permissions:
  contents: write

jobs:
  update-guide:
    # fork からの PR は GITHUB_TOKEN が読み取り専用になり push できないため対象外。
    # このワークフロー自身（github-actions[bot]）のコミットでは動かさない（2 重起動の防止）
    if: >-
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'github-actions[bot]'
    runs-on: ubuntu-latest
    env:
      # ブランチ名は信頼できない入力なので、run: へ直接埋め込まず環境変数で渡す
      TARGET_BRANCH: ${{ github.head_ref }}
    defaults:
      run:
        working-directory: frontend

    steps:
      - name: PR ブランチを取得
        uses: actions/checkout@v7
        with:
          ref: ${{ env.TARGET_BRANCH }}

      - name: Node.js を用意
        uses: actions/setup-node@v7
        with:
          node-version: '26.15.0'
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - name: 依存関係と Chromium を導入
        run: |
          npm ci
          npx playwright install --with-deps chromium

      - name: 撮影用にビルド
        env:
          VITE_GUIDE_SCENARIOS: 'true'
        run: npm run build

      - name: プレビューサーバーを起動して撮影
        env:
          BASE_URL: http://localhost:8080
        run: |
          npx vite preview --port 8080 --strictPort > /tmp/preview.log 2>&1 &
          PREVIEW_PID=$!
          trap 'kill "${PREVIEW_PID}" 2>/dev/null || true' EXIT

          for i in $(seq 1 60); do
            if curl -fsS "${BASE_URL}" > /dev/null 2>&1; then
              break
            fi
            if [ "$i" -eq 60 ]; then
              echo "プレビューサーバーが起動しませんでした。"
              cat /tmp/preview.log
              exit 1
            fi
            sleep 1
          done

          npm run guide

      - name: 差分があればコミットして push
        working-directory: .
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add frontend/public/guide/images docs/manual
          if git diff --cached --quiet; then
            echo "ガイドに差分はありませんでした。"
          else
            # [skip ci]: このコミットで CI や Update Guide を再び起動しない
            git commit -m "docs: 遊び方ガイドのスクリーンショットを更新 [skip ci]"
            git push origin "HEAD:${TARGET_BRANCH}"
          fi
```

**要所**

| 指定 | 理由 |
|---|---|
| `paths` | 画面のコードか撮影スクリプトが変わった PR だけで動かす |
| `concurrency` | 同じブランチに続けて push したら、古い実行を止める |
| `permissions: contents: write` | bot が PR ブランチに push するため |
| `head.repo.full_name == github.repository` | fork からの PR を除外する。`GITHUB_TOKEN` が読み取り専用で push できない |
| `github.actor != 'github-actions[bot]'` | 自分のコミットで再び動かないようにする |
| `[skip ci]` | bot のコミットで CI と Update Guide を起動しない |
| `TARGET_BRANCH` | ブランチ名に `$(...)` などを含めると、`run:` に `${{ }}` で直接埋め込んだ場合はコマンドとして実行される。環境変数にして `"${TARGET_BRANCH}"` と引用符付きで使う |
| `ref: ${{ env.TARGET_BRANCH }}` | マージ結果ではなく PR ブランチ自体を取得し、そこへ push する |

`GITHUB_TOKEN` で push したコミットは、ワークフローを自動では起動しません（ただし PR の実行が承認待ちとして作られることがあるため、`[skip ci]` と bot の除外で止めています。[05 の 14](05-pitfalls.md#p14)）。ブランチ保護で必須チェックを指定すると、bot のコミットに対するチェックがなく待機のままになることがあります。その場合は、手元から空でないコミットを追加します（このリポジトリの `main` にはブランチ保護を設定していません）。

**確認方法**: `frontend/src/` を変更する PR を作り、Actions の「Update Guide」が成功することを確認します。差分があれば bot のコミットが PR に追加され、なければログに `ガイドに差分はありませんでした。` と出ます。

## 手順 12. CI の E2E

**目的**: シナリオを有効にしたビルドに対して E2E を実行し、分割して時間を短くします。

**変えるファイル**: `.github/workflows/ci.yml`

このリポジトリの該当部分です。

```yaml
  e2e-shard:
    # Update Guide（github-actions[bot]）が画像だけをコミットしたときは動かさない（2 重起動の防止）
    if: github.actor != 'github-actions[bot]'
    name: e2e (${{ matrix.browser }} ${{ matrix.shard }}/3)
    runs-on: ubuntu-latest
    timeout-minutes: 15
    strategy:
      # 1 つ失敗しても残りは最後まで実行し、失敗をまとめて把握できるようにする
      fail-fast: false
      matrix:
        browser: [chromium, firefox, webkit]
        shard: [1, 2, 3]

    steps:
    - uses: actions/checkout@v7

    - name: Set up Node.js
      uses: actions/setup-node@v7
      with:
        node-version: '26.15.0'
        cache: 'npm'
        cache-dependency-path: frontend/package-lock.json

    - name: Install dependencies and browser
      working-directory: ./frontend
      # このジョブで使うブラウザだけを入れる
      run: |
        npm ci
        npx playwright install --with-deps ${{ matrix.browser }}

    - name: Build and start preview server
      working-directory: ./frontend
      env:
        # E2E テストは ?scenario= で局面を再現するため、撮影用シナリオを有効にしてビルドする
        VITE_GUIDE_SCENARIOS: 'true'
      run: |
        npm run build
        npx vite preview --port 8080 --strictPort > /tmp/preview.log 2>&1 &
        for _ in $(seq 1 60); do
          curl -fsS http://localhost:8080 > /dev/null 2>&1 && exit 0
          sleep 1
        done
        cat /tmp/preview.log
        exit 1

    - name: Run E2E tests (${{ matrix.browser }} ${{ matrix.shard }}/3)
      working-directory: ./frontend
      env:
        BASE_URL: http://localhost:8080
      run: npx playwright test --project=${{ matrix.browser }} --shard=${{ matrix.shard }}/3

    - name: Upload Playwright report
      if: failure()
      uses: actions/upload-artifact@v7
      with:
        name: playwright-report-${{ matrix.browser }}-${{ matrix.shard }}
        path: frontend/playwright-report
        retention-days: 7

  e2e:
    # 分割したジョブの結果を 1 つにまとめる（必須チェックに指定する名前を変えないため）
    if: always() && github.actor != 'github-actions[bot]'
    needs: e2e-shard
    runs-on: ubuntu-latest
    steps:
    - name: Check E2E results
      run: |
        echo "e2e-shard: ${{ needs.e2e-shard.result }}"
        test "${{ needs.e2e-shard.result }}" = "success"
```

`VITE_GUIDE_SCENARIOS` を付け忘れると、`?scenario=` を使うテストが失敗します。`ci.yml` には、ほかに型チェック・lint・単体テスト・ビルドを行う `test` ジョブと、Docker の起動を確かめる `docker` ジョブがあります。

**確認方法**: PR で `e2e (chromium 1/3)` などの 9 ジョブと、まとめの `e2e` ジョブが成功することを確認します。

## 手順 13. Claude Code の Skill を置く

**目的**: 「マニュアルを更新して」と頼むだけで、Claude Code が決まった手順で更新できるようにします。

**作るファイル**: `.claude/skills/generate-manual/SKILL.md`

要点を抜き出した最小例です。

````markdown
---
name: generate-manual
description: >
  遊び方ガイド（アプリ内ダイアログ、docs/manual/README.md、注釈付きスクリーンショット）を
  画面の実装に合わせて更新する。「マニュアルを更新」「遊び方ガイドを直して」と依頼されたときや、
  画面の文言・配置・操作を変更したあとに使う。
---

# 遊び方ガイドの更新

説明は実装に合わせる。ガイドに合わせてアプリを変えない。

1. `git diff main...HEAD -- frontend/src` で変わった画面を把握する。
2. `frontend/src/guide/content.ts` を更新する。画面の文言は一字一句そろえる。
3. 必要なら `scenarios.ts` と `types.ts` の `ScenarioName` にシナリオを足す。
4. 不要になった画像を削除する。
5. リポジトリ直下で撮影する。

   ```bash
   docker-compose up -d
   docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
   ```

6. 新しい画像だけをコミットし、既存画像の差し替えと `docs/manual/README.md` はコミットしない。
7. テストと型チェックを実行する。

   ```bash
   docker-compose exec -T frontend npm run test
   docker-compose exec -T frontend npm run type-check
   ```
````

実物には、確認する場所の表、画像の扱いの理由、目視の確認項目も書いています。`description` は、Claude Code がこの Skill を使うかどうかの判断材料になるので、依頼で使われそうな言葉を入れます。

**確認方法**: Claude Code で `/generate-manual` と入力するか、「遊び方ガイドを更新して」と依頼し、この手順が使われることを確認します。

## 手順 14. 動作確認のチェックリスト

- [ ] `npm run type-check` と `npm run test` が成功する
- [ ] 開発サーバーで `?scenario=<名前>` が全シナリオ分、意図した画面になる
- [ ] `VITE_GUIDE_SCENARIOS` なしの本番ビルドでは `?scenario=` が無視される（`npm run build && npm run preview` で確認）
- [ ] `docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"` が成功する
- [ ] 画像を 1 枚ずつ開き、赤枠の位置、丸数字の重なりや切れがないことを確認した
- [ ] `docs/manual/README.md` の画像がすべて表示される
- [ ] アプリ内の「遊び方」で画像が表示される
- [ ] 2 回続けて撮影すると、2 回目はすべて `同じ` になる
- [ ] 初回の PR に、手元で撮った画像（すべて新規）を含めた
- [ ] PR で Update Guide と CI が成功する

初回の導入では、すべての画像が「新しく足した画像」です。画像がないと PR の E2E が失敗するので、手元で撮ったものをコミットしてください。その後の運用は [04-operations.md](./04-operations.md) を参照してください。
