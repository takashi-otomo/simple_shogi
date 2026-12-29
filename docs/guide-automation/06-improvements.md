# さらに工夫できるところ

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

どれも**このプロジェクトには未導入**の案です（「いまの状態」に書いた部分を除きます）。コード例は動作を確認していないので、導入するときに試してください。

## 優先順位の目安

| 案 | 主な効果 | 手間 |
|---|---|---|
| [撮影環境を同じコンテナにそろえる](#container) | 手元と CI の差を減らす | 小 |
| [フォントを同梱する](#fonts) | 描画を安定させる | 小 |
| [時計・乱数・アニメーションの固定](#freeze) | 差分の原因をなくす | 小〜中 |
| [画像ごとのしきい値](#threshold) | 小さな変更の見落としを防ぐ | 小 |
| [PR に変更前後の画像を貼る](#comment) | レビューしやすくする | 中 |
| [E2E の準備時間の短縮](#setup) | CI を速くする | 小 |
| [blob レポートの結合](#blob) | 失敗の調査を楽にする | 小 |
| [ダークモード・スマホ幅](#variants) | 対象を広げる | 中 |
| [多言語化](#i18n) | 対象を広げる | 大 |
| [自動検査の追加](#lint) | 品質を保つ | 小 |
| [撮影の並列化](#parallel) | 画像が多いとき速くする | 小 |
| [シナリオの型の整理](#types) | 定義の二重管理をなくす | 小 |
| [Skill による内容定義の更新](#skill) | 文章の更新を楽にする | 導入済み・改善可 |
| [必須チェックとブランチ保護](#protect) | 壊れたままのマージを防ぐ | 中 |

<a id="container"></a>

## 撮影環境を同じコンテナにそろえる

**効果**: 手元（`guide` サービス）と CI の描画差が小さくなります。ブラウザの導入も不要になります。

**やり方**: `update-guide.yml` のジョブを、`docker-compose.yml` と同じイメージで動かします。

```yaml
jobs:
  update-guide:
    runs-on: ubuntu-latest
    container:
      image: mcr.microsoft.com/playwright:v1.66.0-noble
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: '26.15.0'
      - run: npm ci   # playwright install は不要
```

**手間・注意点**:

- タグは `package.json` の `playwright` とそろえます。
- Apple Silicon の Mac では arm64 版、CI では amd64 版が動くので、完全には一致しない可能性があります。手元で `--platform linux/amd64` を指定すると近づきますが、遅くなります。
- コンテナ内では `git` が作業ディレクトリを拒否することがあります（`git config --global --add safe.directory "$GITHUB_WORKSPACE"`）。
- 切り替えた直後は画像がまとめて差し替わります。専用の PR にします。

<a id="fonts"></a>

## フォントをリポジトリに同梱して描画を固定する

**効果**: いまは `frontend/index.html` が Google Fonts（Zen Kaku Gothic New、Shippori Mincho B1）を読み込みます。通信の失敗や配信側の更新で、画像が変わる可能性があります。同梱すればこれがなくなります。

**やり方**: npm パッケージにするのが簡単です。

```bash
npm install @fontsource/zen-kaku-gothic-new @fontsource/shippori-mincho-b1
```

```ts
// main.tsx（使っている太さだけ読み込む）
import '@fontsource/zen-kaku-gothic-new/400.css'
import '@fontsource/zen-kaku-gothic-new/700.css'
import '@fontsource/shippori-mincho-b1/700.css'
```

`index.html` の Google Fonts の `<link>` は削除します。

**手間・注意点**: 日本語フォントはファイル数が多く、配布物が大きくなります。フォントのライセンスを確認します。注釈の丸数字は `sans-serif` を指定しているので、そこも固定するなら `highlight.ts` を直します。同梱しても、OS 側の描画方法の違いは残ります。

<a id="freeze"></a>

## アニメーション・時計・乱数を固定する

**効果**: 撮るたびに変わる要素をなくします。

**いまの状態**: 時刻（`page.clock.setFixedTime`）、`reducedMotion: 'reduce'`、ロケール、タイムゾーン、`screenshot({ animations: 'disabled' })`、ホバー対策（`mouse.move(0, 0)`）は固定しています。

**やり方（足りない場合に追加）**:

```ts
// 乱数を固定する（アプリが Math.random を使う場合）
await page.addInitScript(`{
  let seed = 42
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
}`)

// 外部への通信を止める（広告や解析タグがある場合）
await page.route('**/*', (route) =>
  new URL(route.request().url()).origin === new URL(BASE_URL).origin
    ? route.continue()
    : route.abort()
)
```

入力欄の点滅カーソルは `screenshot` の `caret: 'hide'`（既定値）で消えます。

**手間・注意点**: 外部通信を止める例は、Google Fonts を同梱してから使います。`setFixedTime` は日時を固定するだけで、タイマーは動き続けます。経過時間を画面に出す場合は `page.clock.install()` と `pauseAt()` を検討します。

<a id="threshold"></a>

## 画像ごとの差分しきい値

**効果**: いまは全画像で 300 画素（`NOISE_PIXELS`）です。文字の変化が小さい画像だけ厳しくできます。

**やり方**:

```ts
// types.ts
export interface GuideShot {
  // ...
  /** 描画の揺れとみなす画素数の上限（省略時は NOISE_PIXELS） */
  noisePixels?: number
}

// capture.ts
(await countDifferentPixels(browser, path, fresh)) <= (shot.noisePixels ?? NOISE_PIXELS)
```

さらに、色の差が小さい画素を数えない（RGB の差の合計が一定以下なら同じとみなす）方法や、`pixelmatch` ライブラリを使う方法もあります。

**手間・注意点**: 値は実測して決めます。撮影ログに違った画素数を出すと決めやすくなります（このプロジェクトの実測は、揺れが 50 画素、環境の違いが約 1.5 万〜4 万画素）。

<a id="comment"></a>

## PR に変更前後の画像をコメントで貼る

**効果**: レビューする人が、PR の会話画面でそのまま確認できます。

**やり方**: コミット後に、変わった画像の一覧からコメントを作ります。

```yaml
permissions:
  contents: write
  pull-requests: write

# コミットと push の後
- name: 変更前後をコメントする
  working-directory: .
  env:
    GH_TOKEN: ${{ github.token }}
    PR: ${{ github.event.pull_request.number }}
  run: |
    before=$(git rev-parse HEAD~1); after=$(git rev-parse HEAD)
    url="https://github.com/${GITHUB_REPOSITORY}/blob"
    {
      echo '| 画像 | 変更前 | 変更後 |'
      echo '|---|---|---|'
      git diff --name-only --diff-filter=M "$before" "$after" -- '*.png' | while read -r f; do
        echo "| $(basename "$f") | ![]($url/$before/$f?raw=true) | ![]($url/$after/$f?raw=true) |"
      done
    } > comment.md
    gh pr comment "$PR" --body-file comment.md
```

**手間・注意点**: 差分がないときはこのステップを飛ばします。追加された画像は「変更後」だけの表にします。非公開リポジトリでは画像が表示できるかを確認してください。手軽に済ませるなら、PR の「Files changed」にある画像の比較表示（横並び・スワイプ・重ね合わせ）で足ります。

<a id="setup"></a>

## E2E の準備時間を短くする

**効果**: 実測で一番遅い `firefox 1/3` は、229 秒のうち 157 秒がブラウザの準備でした。

**やり方**: Playwright 公式コンテナを使えば、ブラウザとシステム依存の導入が不要になります。

```yaml
e2e-shard:
  runs-on: ubuntu-latest
  container:
    image: mcr.microsoft.com/playwright:v1.66.0-noble
    options: --ipc=host
  env:
    HOME: /root   # Firefox を root で動かすときに必要
```

ブラウザ（`~/.cache/ms-playwright`）を `actions/cache` で保存する方法もあります。

```yaml
- uses: actions/cache@v4   # 最新版を確認して使う
  with:
    path: ~/.cache/ms-playwright
    key: playwright-${{ runner.os }}-${{ matrix.browser }}-${{ hashFiles('frontend/package-lock.json') }}
```

**手間・注意点**: キャッシュしても、システム依存の導入（`npx playwright install-deps`）は毎回必要です。Playwright の公式文書は、復元にかかる時間がダウンロードと大差ないためキャッシュを勧めていません。まずコンテナを試し、実測で比べてください。コンテナもイメージの取得に時間がかかります。

<a id="blob"></a>

## blob レポートを `merge-reports` でまとめる

**効果**: いまは失敗したジョブごとに HTML レポートが分かれます。まとめれば 1 つで確認できます。

**やり方**:

```ts
// playwright.config.ts
reporter: process.env.CI
  ? [['list'], ['blob']]
  : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
```

```yaml
# 各分割ジョブ
- uses: actions/upload-artifact@v7
  if: ${{ !cancelled() }}
  with:
    name: blob-${{ matrix.browser }}-${{ matrix.shard }}
    path: frontend/blob-report

# 結果をまとめるジョブ（checkout と npm ci の後）
- uses: actions/download-artifact@v7   # 最新版を確認して使う
  with:
    path: frontend/all-blob-reports
    pattern: blob-*
    merge-multiple: true
- run: npx playwright merge-reports --reporter html ./all-blob-reports
  working-directory: frontend
```

**手間・注意点**: まとめるジョブにも Node と依存関係が必要になり、数十秒増えます。`.gitignore` に `blob-report/` を足します。

<a id="variants"></a>

## ダークモード・スマホ幅の画像

**効果**: 利用者の画面に近い説明を出せます。

**やり方**: `GuideShot` に撮影条件を足します。

```ts
export interface GuideShot {
  // ...
  viewport?: { width: number; height: number }
  colorScheme?: 'light' | 'dark'
}

// capture.ts
const context = await browser.newContext({
  viewport: shot.viewport ?? { ...GUIDE_VIEWPORT },
  colorScheme: shot.colorScheme ?? 'light',
  // ...
})
```

**手間・注意点**: ダークモードはアプリ側の対応が先です。画像の枚数が掛け算で増えるので、代表的な画面だけにします。幅が狭いと配置が変わり、説明文（「右の棋譜」など）が合わなくなることがあります。

<a id="i18n"></a>

## 多言語化

**効果**: 1 つの定義から、言語ごとのダイアログ・Markdown・画像を作れます。

**やり方**: 文章（`title`、`body`、`caption`、`alt`）を言語ごとに分け、撮影を言語の数だけ繰り返します。注釈対象は表示名（`name: '対局を始める'`）ではなく、言語に依存しない指定（`data-testid` など）に寄せます。

```ts
for (const locale of ['ja-JP', 'en-US']) {
  const context = await browser.newContext({ locale /* ... */ })
  // 出力先: public/guide/images/<言語>/<id>.png
}
```

**手間・注意点**: アプリ本体の多言語化が前提で、作業量が大きくなります。翻訳の確認者が必要です。

<a id="lint"></a>

## 代替テキストや注釈番号の自動検査

**効果**: 画像を撮る前に、定義の誤りを見つけます。

**いまの状態**: `content.test.ts` が、id の重複、番号の連番、説明と代替テキストが空でないこと、シナリオの存在を検査しています。`targets.test.tsx` は、操作と注釈の対象が 1 つの要素に定まることを検査します。

**追加できる検査**:

```ts
// 定義にない画像（不要になったファイル）が残っていないか
import { readdirSync } from 'node:fs'
const files = readdirSync('public/guide/images').filter((f) => f.endsWith('.png'))
expect(files.sort()).toEqual(shots.map((s) => `${s.id}.png`).sort())

// 画面に出る文章に開発用語がないか
const text = JSON.stringify(GUIDE)
for (const word of ['モーダル', 'トースト']) expect(text).not.toContain(word)
```

**手間・注意点**: 画像の過不足の検査は、画像を足す PR では画像もそろえる必要があります（[05 の 7](05-pitfalls.md#p7) と同じ）。丸数字同士の重なりは、撮影時に座標を比べれば検出できます。

<a id="parallel"></a>

## 画像撮影の並列化

**効果**: 画像が数十〜数百枚になったときに、撮影が速くなります。

**やり方**: 1 枚ごとにコンテキストを分けているので、並列にできます。

```ts
const queue = [...shots]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let shot = queue.shift(); shot; shot = queue.shift()) {
      await captureAndKeepIfSame(browser, shot) // 失敗の記録は現在の実装と同じように行う
    }
  })
)
```

**手間・注意点**: いまは「プレビューサーバーを起動して撮影」のステップ全体が約 14 秒（17 枚）なので、効果はほとんどありません。並列数を上げると、描画のタイミングが変わり不安定になることがあります。

<a id="types"></a>

## 撮影シナリオの型安全化

**効果**: いまは `types.ts` の `ScenarioName` と `scenarios.ts` の `SCENARIOS` の両方に名前を書きます。1 か所にできます。

**やり方**:

```ts
// scenarios.ts
export const SCENARIOS = {
  start: () => scene(createInitialGameState()),
  // ...
} satisfies Record<string, () => { game: GameState; history: GameRecord[] }>

export type ScenarioName = keyof typeof SCENARIOS
```

**手間・注意点**: `types.ts` は `scenarios.ts` から `import type` します。いまの `Record<ScenarioName, ...>` でも型の抜けは検出できるので、優先度は低めです。シナリオの中身は、実際の指し手を `gameReducer` に通して作る今の方式を保ちます（指せない手はエラーになります）。

<a id="skill"></a>

## 生成 AI（Claude Code の Skill）による内容定義の更新

**効果**: 画面の変更に合わせた `content.ts` の書き換えを任せられます。このリポジトリには `.claude/skills/generate-manual/SKILL.md` があります。

**任せてよい範囲と、人が確認する点**:

| Skill に任せる | 人が確認する |
|---|---|
| 変更差分の調査 | 説明が仕様の意図と合っているか |
| `content.ts` の文章と注釈対象の下書き | 画面の文言と一字一句同じか |
| シナリオの追加 | 実際に到達できる状態か |
| 撮影と Markdown の生成、テストの実行 | 画像を 1 枚ずつ開き、赤枠と番号の位置を見る |
| 不要な画像の削除の提案 | 禁止事項や注意書きの抜けがないか |

**やり方の工夫**: PR で `frontend/src/components/` が変わったのに `content.ts` が変わっていなければ、警告を出すステップを足します。

```bash
git diff --name-only origin/main...HEAD > changed.txt
if grep -q '^frontend/src/components/' changed.txt && ! grep -q '^frontend/src/guide/content.ts' changed.txt; then
  echo "::warning::画面が変わっています。遊び方ガイドの文章を確認してください"
fi
```

（`actions/checkout` に `fetch-depth: 0` が必要です。）

**手間・注意点**: テストは「対象が存在するか」は分かりますが、「説明が正しいか」は分かりません。実装に不具合があると、AI は不具合どおりの説明を書くことがあります。

<a id="protect"></a>

## 必須チェックとブランチ保護

**効果**: テストが失敗した状態でのマージを防ぎます。いまは `main` にブランチ保護を設定していません。

**やり方**: 必須チェックに `test`、`e2e`、`docker` を指定します。分割ジョブ（`e2e (chromium 1/3)` など）ではなく、まとめ役の `e2e` を指定します。

bot のコミットでチェックが待機になる問題（[05 の 14](05-pitfalls.md#p14)）には、GitHub App のトークンで push する方法があります。

```yaml
- uses: actions/create-github-app-token@v2   # 最新版を確認して使う
  id: app
  with:
    app-id: ${{ vars.APP_ID }}
    private-key: ${{ secrets.APP_PRIVATE_KEY }}
- uses: actions/checkout@v7
  with:
    ref: ${{ env.TARGET_BRANCH }}
    token: ${{ steps.app.outputs.token }}
```

**手間・注意点**:

- この方式にすると bot のコミットでもワークフローが起動します。`[skip ci]` を外し、`github.actor` の条件を App のアカウント名に合わせて見直さないと、狙いどおりに動きません。
- Update Guide は無限に繰り返さないようにします（同じ画像なら「差分なし」で止まりますが、条件でも防ぎます）。
- `ci.yml` の各ジョブは `github.actor` の条件で「スキップ」になります。スキップされたジョブは必須チェックでは成功扱いになるため、条件の付け方を確認してください。
- `ci.yml` の `pull_request` は `main` と `develop` 向けです。保護するブランチと対象をそろえます。

## 読み上げの読みの検査（参考: google/mecari）

**参考**: [google/mecari](https://github.com/google/mecari)（Apache 2.0）。日本語の文から読み（発音）とアクセント（高低）を推定する C++ のライブラリで、学習済みのモデルが公開されています。TTS 向けの読み（例:「東京」→「とーきょー」、助詞の「は」→「わ」）や、数字・日付・金額の読み方への変換ができます。ビルドには Bazel と Clang（C++20）が要り、WebAssembly のデモもあります。

**使い道**: 字幕（読み上げの原稿）が増えて、VOICEVOX の読み間違いを人が聞いて探すのが大変になったときに、次の 2 通りが考えられます。

| 使い方 | 内容 | 評価 |
|---|---|---|
| 読みの検査 | mecari の読みと VOICEVOX の読み（`audio_query` の結果）を CI で比べ、違う語を一覧にして人が確かめる。直す語は `pronunciation.ts` に足す | 現実的。字幕が増えたときに効く |
| 読み上げに使う | mecari の読みとアクセントを VOICEVOX に渡して読ませる | アクセントの形式の変換が要り、作業が一番多い |

**今の判断（2026-12-15）**: 見送ります。字幕は 9 文で、試聴のときに読み間違いはありませんでした。字幕が増えて読み間違いが目立つようになったら、「読みの検査」として入れることを検討します。
