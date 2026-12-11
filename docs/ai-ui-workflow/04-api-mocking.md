# 04 撮影データの固定（MSW・page.route()・DB）

## 目的

マニュアル撮影のたびに、同じ画面状態（件数・日付・文言）を出すことが目的です。PDF は、通常のモックに加えて次の2つの課題を解決する必要があるとしています（p.8）。

| 課題 | 内容 | PDF の対策 |
|---|---|---|
| 初期描画のレースコンディション | Service Worker の起動前に React が初回リクエストを送ると、実 API のエラーや空画面が撮影される | 起動完了まで描画を待つ |
| 画面遷移時のモード維持 | 別ルートへ遷移してもモックモードが外れないようにする | `sessionStorage` に保持する |

方式は大きく、アプリ側で切り替える MSW（方式A）と、撮影スクリプト側で横取りする `page.route()`（方式B）の2つです。判定の凡例は [README](./README.md) と同じです。

## 方式A: MSW + `?mode=manual`（p.8–12, p.14–15）

PDF は「MSW v2 ベース」の実装例と明記しています（p.8）。

### ディレクトリ構成（p.8、`mode.ts` は p.14 の訂正で追加）

```text
src/
├── app/
│   └── layout.tsx           # MockProvider の組み込み
├── components/
│   └── MockProvider.tsx     # ?mode=manual の検知と MSW の起動制御
└── mocks/
    ├── browser.ts           # ブラウザ用 MSW セットアップ
    ├── handlers.ts          # API モックハンドラ
    ├── manual-seeds.ts      # 撮影用の固定シードデータ
    └── mode.ts              # モード判定（訂正版で分離）
```

### 構成要素

| ファイル | 内容 | コード |
|---|---|---|
| `manual-seeds.ts`（p.8–9） | 固定の受注3件（`ord-001`〜`ord-003`）。`structuredClone` で複製して使い、`addOrder` で採番して先頭に追加。リロードすると初期状態に戻る | [manual-seeds.ts](./verification/pdf-code/src/mocks/manual-seeds.ts) |
| `handlers.ts`（p.10） | `GET /api/orders` は `delay(50)` の後に `{ items, total }` を返す。`POST /api/orders` は追加して 201 を返す | [handlers.ts](./verification/pdf-code/src/mocks/handlers.ts) |
| モード判定（p.10–11, p.14） | `?mode=manual` で `sessionStorage` に保存、`?mode=normal` で解除。本番（`NODE_ENV === 'production'`）では `NEXT_PUBLIC_ENABLE_MANUAL_MOCK=true` のときだけ有効 | [mode.ts](./verification/pdf-code/src/mocks/mode.ts) |
| `browser.ts` | `setupWorker(...manualHandlers)` を定義 | [訂正前](./verification/pdf-code/src/mocks/browser.v1.ts) / [訂正方針に基づく最小形](./verification/pdf-code/src/mocks/browser.v2.ts)（PDF に全文は無い） |
| `MockProvider.tsx`（p.11, p.14–15） | マニュアルモードのときだけ `browser.ts` を動的 import して `worker.start()` し、完了まで `children` を描画しない | [訂正前](./verification/pdf-code/src/components/MockProvider.v1.tsx) / [訂正版](./verification/pdf-code/src/components/MockProvider.v2.tsx) |
| `layout.tsx`（p.11–12） | `children` を `MockProvider` で包む | [layout.tsx](./verification/pdf-code/src/app/layout.tsx) |

`worker.start()` の指定は次のとおりです（p.11, p.15）。

```ts
await worker.start({
  onUnhandledRequest: 'bypass', // MSW v3 では onUnhandledFrame（N11）
  serviceWorker: { url: '/mockServiceWorker.js' },
});
```

### セットアップ時の注意3点（p.12）

1. **Service Worker ファイル:** `npx msw init public/ --save` で `public/mockServiceWorker.js` を生成し、コミットする。
2. **環境変数:** プレビュー環境に `NEXT_PUBLIC_ENABLE_MANUAL_MOCK=true` を登録し、本番には設定しない。
3. **Server Components:** サーバー側の `fetch` は `browser.ts` では横取りできないため、`searchParams` の `mode === 'manual'` を見て `manualSeedStore` を直接返す分岐を入れる。→ この方法には問題があります（N12）。

## PDF 自身の訂正（p.13–15）

| 訂正 | PDF の指摘 | 訂正内容 | 評価 |
|---|---|---|---|
| ③ Hydration Mismatch | `useState(() => !isManualMockMode())` は、SSR では `true`、`?mode=manual` のクライアントでは `false` になる | 初期値を `!isManualMockEnabledEnv()` にし、SSR とクライアントで揃える | 🟡 論理的に正しい（Next.js 上では未実行）。ただし副作用あり（N13） |
| ④ `setupWorker` の SSR 干渉 | `browser.ts` を静的 import すると、トップレベルの `setupWorker` がサーバー側で評価される | モード判定を `mode.ts` に分離し、`browser.ts` は `useEffect` 内でのみ動的 import する | ✅ 実測で正しい |

## 方式B: Playwright `page.route()`（p.23–26）

撮影スクリプトがブラウザの通信を横取りし、固定の JSON を返します。フロントエンド本体に `MockProvider` や `?mode=manual` の分岐を入れずに済み、モックが撮影スクリプト側に集約されます（p.23–24）。

```ts
await page.route('**/api/orders', async (route) => {
  if (route.request().method() === 'GET') {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: orders, total: orders.length }),
    });
    return;
  }
  // …POST は created を返し、それ以外は route.continue()
});
```

上は抜粋です。全文は [capture-order-guide.route.ts](./verification/pdf-code/scripts/manual/capture-order-guide.route.ts)、訂正版は [reference/scripts/manual/capture-order-guide.ts](./reference/scripts/manual/capture-order-guide.ts) を参照してください。モックは `page.goto()` より前に登録します（p.26）。

### 注意2点（p.30）

| 場面 | PDF の対処 |
|---|---|
| Server Components でサーバー側から DB や外部 API に接続する画面（`page.route()` では横取りできない） | CI のビルド・起動ステップにダミーの環境変数を渡すか、クライアント側で取得する構成（React Query / SWR 等）にする |
| 認証が必要な画面 | セッション確認 API（例: `**/api/auth/session`）にログイン済みユーザーを返すモックを追加する |

## DB に依存する場合（p.30–33）

### データ取得の経路による違い（p.30）

| パターン | `page.route()` のみで動くか | PDF の推奨 |
|---|---|---|
| A. クライアントフェッチ型（SPA、React Query / SWR、`useEffect` で `/api/...` を呼ぶ） | 問題なく動く | CI に DB を立てる必要はない |
| B. サーバー直接接続型（Server Components / SSR / Server Actions が DB を直接参照） | そのままでは動かない | CI に使い捨ての DB コンテナを立て、シードを投入する |

`page.route()` はブラウザ発の通信だけを横取りし、サーバーと DB の間は対象外です（🟡 論理的に正しい）。

### `services:` と固定シード（p.31）

GitHub Actions の `services:` で `postgres:16-alpine` を起動し、`DATABASE_URL` を設定して `npx prisma migrate deploy` と `npx tsx prisma/seed-manual.ts` を実行してから、ビルド・起動・撮影を行う例が示されています（🟡 構成は妥当、未実行）。アプリにモック分岐が不要で、スキーマ変更で画面が壊れた場合の検知も兼ねる、というのが PDF の挙げる利点です。

### 安定させるためのポイント（p.31–32）

- **日時・ID の固定:** シードに `NOW()` やランダムな UUID を使わず、固定値を投入する。画面に「今日の日付」がある場合は `page.clock.setFixedTime()` でブラウザの時計も固定する（✅ Playwright 1.65 に `page.clock.setFixedTime` が存在することを確認）。
- **スクリプト間のデータ汚染:** 各撮影スクリプトの冒頭でシードをリセット（`TRUNCATE` + 再投入）するか、読み取り系→更新系の順序を固定する。
- **外部 API の併用:** DB はコンテナで動かし、認証・決済・メール送信などの外部 SaaS だけ `page.route()` やテスト用環境変数でスタブ化する。

### MSW で切り離せる範囲（p.32）

| データ取得の経路 | MSW で DB 依存を切れるか | 仕組み | 補足 |
|---|---|---|---|
| ① ブラウザ → 自社 API → DB | 切れる | `msw/browser` または `page.route()` | |
| ② SSR サーバー → 別バックエンド API → DB | 切れる | `msw/node` で Node 上の `fetch` を横取り | ⚠️ Next.js のサーバー側と組み合わせる場合は相性問題が知られており、実プロジェクトでの確認が必要 |
| ③ SSR サーバー → DB 直接接続 | 切れない | HTTP ではないため対象外 | 🟡 |

### 段階的な運用と Repository 層（p.32–33）

- **グラデーション運用:** 最初は全エンドポイントを MSW で固定し、API ができた機能から順にハンドラを外して実環境へ切り替える。PDF は `onUnhandledRequest: 'bypass'` を挙げていますが、MSW v3 では `onUnhandledFrame` です（N11）。
- **部分モック:** コア画面は使い捨て DB に繋ぎ、外部決済・外部認証・集計済みダッシュボードの数値など、シードで再現しにくい箇所だけ MSW で差し替える。
- **モックの共有:** MSW のハンドラは、ローカル開発・プレビュー URL・Playwright 撮影・単体テストで使い回せる。
- **直接 DB 接続（③）の場合:** データ取得を API（Route Handlers）経由に寄せるか、`OrderRepository` のようなインターフェースを挟み、`DATA_SOURCE=manual_mock` などの環境変数で Prisma 実装とメモリ上の固定シード実装を切り替える（p.33）。

## 検証結果

### 撮影シナリオ

PDF の `?mode=manual` 版撮影スクリプト（無修正）と、PDF の `mode.ts` / `browser.ts`（v2 形）/ `handlers.ts` / `manual-seeds.ts` をバンドルして実行しました。

| シナリオ | MSW | `worker.start` の指定 | 結果 |
|---|---|---|---|
| B | v2（2.15.0） | `onUnhandledRequest`（PDF のまま） | ✅ 固定シード3件が写り成功 |
| C | v3（3.0.10） | `onUnhandledRequest`（PDF のまま） | ✅ 成功。型エラーになるが、実行時は無視され既定の warn になる |
| D | v3（3.0.10） | `onUnhandledFrame` | ✅ 固定シード3件が写り成功 |

検証したのは Next.js ではなく[検証用アプリ](./verification/fixture/app.ts)です。`MockProvider` と `layout.tsx` は実行していません。また、この撮影スクリプトは手順 01–02 までで、登録ボタンは押しません。

### その他の確認

| 確認項目 | 結果 |
|---|---|
| 型チェック（MSW v2） | ✅ PDF のコードは型エラーなし |
| 型チェック（MSW v3） | ❌ `MockProvider` の `worker.start({ onUnhandledRequest })` が TS2353 |
| SSR（Node）で `setupWorker` をトップレベル実行（v2） | ✅ 例外を確認: ``[MSW] Failed to execute `setupWorker` in a non-browser environment`` |
| 同（v3） | ✅ Node から `msw/browser` を import できない（exports 未定義） |
| `msw init public/ --save`（v3） | ✅ `public/mockServiceWorker.js` が生成され、`package.json` に `msw.workerDirectory` が追記される |
| `page.route('**/api/orders')` のマッチ範囲 | ✅ `/api/orders` にはマッチ。`/api/orders?page=2` と `/api/orders/ord-001` にはマッチしない（N8） |

方式B の撮影は、シナリオA（PDF 版）とシナリオE（訂正版）で3枚とも成功しています（[02](./02-annotated-screenshots.md)）。確認コードは [checks/ssr-setupworker.mjs](./verification/checks/ssr-setupworker.mjs) と [checks/route-glob.ts](./verification/checks/route-glob.ts) です。

## 問題点と訂正

| 番号 | 問題 | 影響 | 訂正・対処 |
|---|---|---|---|
| N8 [中] | `page.route('**/api/orders')` はクエリ付き URL・サブパスにマッチしない（✅ 実測） | 該当するリクエストがモックされない | 訂正版は正規表現 `/\/api\/orders(\?.*)?$/`（サブパスは対象外なので、必要なら別途登録） |
| N9 [低] | `` `ord-00${n}` `` 形式の採番（`page.route()` 版・MSW 版とも） | 10件目以降で桁が崩れる | `padStart` を使う（訂正版スクリプトで対応。MSW のシードは自分で修正が必要） |
| N10 [中] | シードが MSW 版は3件（登録後は `ord-004`）、`page.route()` 版は2件（登録後は `ord-003`） | 手順03の固定参照 `ord-003` は、MSW 版と組み合わせると新規登録行ではなく既存の行を指し、エラーにならず誤った画面のまま成功する（コード読み取りによる判断、🟡） | 訂正版は API 応答の `id` を使う |
| N11 [低] | MSW v3 で `onUnhandledRequest` が `onUnhandledFrame` に改名 | 型エラー。実行時は無視され既定の warn になる | `msw@2` に固定するか、書き換える |
| N12 [中] | Server Components で `manualSeedStore` を直接返す分岐（p.12） | モジュール単位の可変状態がサーバーでは全リクエストで共有され、撮影中の登録データが他の閲覧者に混ざる。本番コードにモック分岐が入り、PDF の「本番コードを汚さない」方針（p.23, p.26, p.31）とも矛盾する | この分岐は避ける。クライアント側の取得 + `page.route()`、または使い捨て DB を使う |
| N13 [低] | 訂正版 `MockProvider` の副作用 | 開発環境と `NEXT_PUBLIC_ENABLE_MANUAL_MOCK=true` のプレビューでは、通常の閲覧でも SSR 出力が常に `null`（ハイドレーション後に描画） | 本ドキュメントの訂正版コードには含めていません。このトレードオフを許容できるか確認してください |

## どちらを選ぶか

| 目的 | 推奨 | 理由 |
|---|---|---|
| 撮影専用 | **方式B（`page.route()`）** | 本番コードにモック分岐が入らない。✅ 検証用アプリで撮影を確認済み |
| ローカル開発・プレビュー・単体テストでもモックを共有したい | 方式A（MSW） | 同じハンドラと固定データを使い回せる |

- MSW を使う場合は、`msw@2` に固定するか、v3 なら `onUnhandledFrame` に書き換えます。
- 方式B を使う場合は、訂正版の撮影スクリプトを基にしてください（N7〜N9 などに対応済み）。
- サーバー側から DB へ直接接続する画面は、どちらの方式（ブラウザ側の横取り）でも対応できません。使い捨て DB か Repository 層での切り替えを検討してください。
