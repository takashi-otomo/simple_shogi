# 02 赤枠・番号バッジ付きスクリーンショットの自動撮影

## 概要

Playwright の `boundingBox()` で対象要素の座標を取得し、独立したオーバーレイ層（赤枠と丸数字バッジ）を一時的に描画して撮影し、撮影後に削除する方式です（p.1）。対象要素の CSS（`overflow: hidden` や `position`）に干渉しないため、レイアウトを崩さずに注釈を付けられる、というのが PDF の説明です（p.1）。

判定の凡例は [README](./README.md) と同じです（✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず）。

### 推奨ディレクトリ構成（p.1）

```text
.
├── .github/
│   └── workflows/
│       └── update-manual-screenshots.yml  # GitHub Actions 定義
├── docs/
│   └── manual/
│       ├── order-guide.md                 # 操作マニュアル本体
│       └── images/                        # 自動更新されるスクリーンショット格納先
└── scripts/
    └── manual/
        ├── highlight.ts                   # 赤枠・番号バッジ描画ヘルパー
        └── capture-order-guide.ts         # 撮影シナリオ実行スクリプト
```

画像の保存先は、PDF 自身が後で `docs/manual/images/<feature-name>/` に統一すると訂正しています（p.12–13、[07 訂正一覧](./07-corrections.md)）。

## highlight.ts の仕様（p.1–3）

コード全文は [verification/pdf-code/scripts/manual/highlight.ts](./verification/pdf-code/scripts/manual/highlight.ts) を参照してください。

### インターフェース

```ts
export interface HighlightTarget {
  locator: Locator;
  stepNumber: number;
  badgePosition?: 'top-left' | 'top-right'; // デフォルト: top-left
}

captureWithAnnotations(page, outputPath, targets, { fullPage })
```

`fullPage` の既定値は `false` です。出力先ディレクトリは自動で作成します。

### 処理の流れ

1. 各対象の表示を `waitFor({ state: 'visible' })` で待ち、`boundingBox()` で座標を取得します（取得できなければ例外）。
2. `page.evaluate()` で、スクロール量を加えた座標にオーバーレイを描画します。
3. 150ms 待機します（`page.waitForTimeout(150)`）。
4. `animations: 'disabled'` を指定して撮影します。
5. オーバーレイを削除します。

### 描画仕様

| 対象 | 仕様 |
|---|---|
| 赤枠 | 色 `#EF4444`、太さ 3px、角丸 6px、要素との余白 4px、白の外側シャドウ（`0 0 0 2px rgba(255, 255, 255, 0.85)`） |
| バッジ | 直径 26px、赤地（`#EF4444`）に白の太字 14px、位置は -14px（左上または右上）、白縁 2px、影あり |
| オーバーレイ | id は `__manual_annotation_overlay__`、`z-index: 2147483647`、`pointer-events: none` |

## 撮影スクリプトの3系統

| 系統 | 掲載箇所 | 接続先とモック | 画像の保存先 | 撮影内容 |
|---|---|---|---|---|
| (a) `?mode=manual` 版 | p.3–4 | `PREVIEW_URL`（必須）+ `?mode=manual` | `docs/manual/images/`（フラット） | 手順 01–02 |
| (b) Skill テンプレート | p.7 | `PREVIEW_URL`（必須）+ `?mode=manual` | `docs/manual/images/<feature-name>/` | 雛形（[03](./03-generate-manual-skill.md)） |
| (c) `page.route()` 版 | p.24–26 | `BASE_URL`（既定 `http://localhost:3000`）+ `page.route()` | `docs/manual/images/orders/` | 手順 01–03 |

コード: [(a)](./verification/pdf-code/scripts/manual/capture-order-guide.preview.ts) / [(c)](./verification/pdf-code/scripts/manual/capture-order-guide.route.ts)。モックの仕組みは [04 API モック](./04-api-mocking.md) を参照してください。

### 共通設定

| 項目 | 値 |
|---|---|
| `viewport` | 1280×800 |
| `deviceScaleFactor` | 2 |
| `locale` | `ja-JP` |
| `timezoneId` | `Asia/Tokyo` |
| ブラウザ | Chromium、`headless: true` |

## 安定運用のポイント（p.5）

| PDF の指摘 | 検証メモ |
|---|---|
| `ubuntu-latest` には日本語フォントが無いため `fonts-noto-cjk` を入れる | 🟡 一般論として妥当（CI では未実行） |
| 無限ループ防止のためコミットメッセージに `[skip ci]` を含める | PDF 自身が後で、他の CI まで止まるとして訂正しています（p.13–14）。ループ防止の考え方は [05 CI ワークフロー](./05-ci-workflows.md) を参照 |
| 撮影対象には `data-testid` を付与する | 🟡 妥当 |
| Vercel Protection がある場合は `extraHTTPHeaders` に `x-vercel-protection-bypass` を渡す | 🟡 ヘッダーの仕様は妥当（未実行）。ただし PDF の撮影スクリプトはどれも `VERCEL_BYPASS_SECRET` を読んでいません（N19） |

## 検証結果

| 確認項目 | 結果 |
|---|---|
| `page.route()` 版スクリプトを無修正で実行（シナリオA） | ✅ 3枚の撮影に成功。モックデータが写り、03 で `ord-003` の行に赤枠 |
| `fullPage: true` でビューポート外（y≈1850）の要素に注釈 | ✅ 正しい位置に付く。ずれの問題はなし（N24） |
| 撮影後のオーバーレイ除去 | ✅ 除去される |
| `div` で作ったモーダル上の注釈 | ✅ 写る |
| ネイティブ `<dialog>.showModal()` 上の注釈 | ❌ 写らない（N6）。シナリオA の `02_create_modal.png` でも赤枠は写りませんでした |

シナリオA はエラーなく完了するため、注釈の欠落は画像を目で見ないと気づけません。

検証は本番アプリではなく、[検証用アプリ](./verification/fixture/)に対して行いました。生成した画像は `verification/output/` に出力されます（git 管理外）。実行手順は [run-all.sh](./verification/run-all.sh)、境界条件の確認コードは [checks/highlight-edge-cases.ts](./verification/checks/highlight-edge-cases.ts) です。

## 問題点と訂正

| 番号 | 問題 | 影響 | 訂正版での対処 |
|---|---|---|---|
| N6 [中] | ネイティブ `<dialog>`（top layer）は `z-index` で越えられない | ダイアログを開いた画面で注釈が写らない（✅ 実測） | `:modal` を検出したら、オーバーレイを popover として top layer に載せる |
| N7 [中] | `networkidle` は Playwright で DISCOURAGED。登録後の `waitForLoadState('networkidle')` は、到達済みなら即座に戻る | POST と再描画を待つ保証がない（検証用アプリでは応答が速く、偶然成功） | `expect(...).toBeVisible()` と `waitForResponse` で待つ |
| N8 [中] | `page.route('**/api/orders')` はクエリ付き URL やサブパスにマッチしない（✅ 実測） | `/api/orders?page=2` などがモックされない | 正規表現 `/\/api\/orders(\?.*)?$/` を使う（サブパスは対象外） |
| N9 [低] | `` `ord-00${n}` `` や `` `ORD-2026-010${n}` `` の採番 | 10件目以降で `ord-0010` / `ORD-2026-01010` になる | `padStart` で採番 |
| N10 [中] | シード件数が MSW 版は3件、`page.route()` 版は2件で、手順03は `ord-003` を固定参照 | MSW 版のシードと組み合わせると、`ord-003` は新規登録行ではなく既存の行になる（新規行は `ord-004`）。エラーにならず誤った画面のまま成功する（コード読み取りによる判断、🟡） | 登録 API の応答の `id` を使う |
| N19 [低] | v2 の YAML は `VERCEL_BYPASS_SECRET` を渡すが、スクリプトが読まない | 認証保護のあるプレビューでバイパスされない | 環境変数があるときだけ `x-vercel-protection-bypass` を付与 |
| N25 [低] | 固定 150ms 待機で、Web フォントの読み込み完了を待たない | 読み込み途中の状態が撮影される可能性がある | `document.fonts.ready` と 2 フレームを待つ |

## 訂正版の使い方

[reference/scripts/manual/](./reference/scripts/manual/) の2ファイルを、アプリ側の `scripts/manual/` に置いて使います。撮影シナリオは受注管理を例にしたテンプレートなので、URL・`data-testid`・シードは対象アプリに合わせて書き換えてください。

```bash
BASE_URL=http://localhost:3000 npx tsx scripts/manual/capture-order-guide.ts
```

### highlight.ts（[訂正版](./reference/scripts/manual/highlight.ts)）

呼び出し方（`captureWithAnnotations` の引数）は PDF 版と同じです。

- `:modal` を検出したときは、`popover` と `showPopover()` で注釈を top layer に載せる
- `document.fonts.ready` と 2 フレームの描画を待ってから撮影する
- 撮影に失敗しても `finally` でオーバーレイを除去する

### capture-order-guide.ts（[訂正版](./reference/scripts/manual/capture-order-guide.ts)）

- `page.route()` は正規表現で指定する
- 作成された行の ID は `waitForResponse` で受けた API 応答から取る
- `page.clock.setFixedTime` で日時を固定する
- 接続先は `BASE_URL` → `PREVIEW_URL` → `http://localhost:3000` の順に決める
- `VERCEL_BYPASS_SECRET` があればヘッダーを付与する
- 採番は `padStart` で桁を固定する

**確認状況:** ✅ 訂正版スクリプトで3枚の撮影に成功しました（シナリオE）。✅ 訂正版 `highlight.ts` では、ネイティブ `<dialog>` 上でも注釈が写ることを確認しました。✅ ダイアログを開いた状態（スクロール位置 600）で `fullPage: true` を指定した撮影でも、注釈がダイアログ内の要素に正しく重なりました（`checks/highlight-edge-cases.ts` の4番目のケース）。Vercel のバイパスヘッダーも実環境では未確認です。
