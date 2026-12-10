# 検証環境

## 目的と構成

PDF に掲載されたコードが **記載のまま** 動くかを確かめるための環境です。あわせて、訂正版（[../reference/](../reference/)）の動作も確認します。判定結果は [../08-feasibility.md](../08-feasibility.md) にまとめています。

```text
verification/
├── package.json / package-lock.json   # 依存パッケージ（msw は v3、msw2 は v2 の別名）
├── run-all.sh                         # 一括実行スクリプト
├── tsconfig.base.json                 # 型チェックの共通設定
├── tsconfig.msw2.json                 # pdf-code/ を MSW v2 の型でチェック
├── tsconfig.msw3.json                 # pdf-code/ を MSW v3 の型でチェック
├── tsconfig.reference.json            # ../reference/ と checks/ の型チェック
├── fixture/                           # 検証用の最小アプリ
│   ├── server.mjs                     # HTTP サーバー（画面と「本番相当」の API）
│   ├── index.html                     # 画面の HTML とスタイル
│   ├── app.ts                         # クライアント（?mode=manual で MSW を起動）
│   └── build.sh                       # app.ts を3通りにバンドル
├── checks/                            # 個別の挙動確認
│   ├── highlight-edge-cases.ts        # fullPage / native dialog / native dialog + fullPage / div モーダル
│   ├── route-glob.ts                  # page.route のマッチ範囲
│   └── ssr-setupworker.mjs            # Node 上の setupWorker
├── pdf-code/                          # PDF 掲載コードの無修正写し（対応表は pdf-code/README.md）
└── output/                            # 実行結果（git 管理外）
```

| ディレクトリ | 位置づけ |
|---|---|
| `pdf-code/` | PDF の **無修正** の写し。不具合があっても直さない。`browser.v2.ts` だけは PDF に全文が無いため、訂正方針に沿った最小形 |
| `../reference/` | 訂正版 |

## 必要なもの

| 項目 | 用途 |
|---|---|
| Node.js（検証時は v24.3.0） | スクリプトの実行 |
| Docker | actionlint の実行 |
| ネットワーク | npm パッケージと Playwright のブラウザの取得 |
| 空きポート 3101〜3103 | 検証用サーバー |

## 実行手順

```bash
cd docs/ai-ui-workflow/verification
npm ci
npx playwright install chromium
npm run verify          # = bash ./run-all.sh
```

### 型チェック

```bash
npm run typecheck:msw2   # = tsc -p tsconfig.msw2.json（期待結果: エラーなし）
npm run typecheck:msw3   # = tsc -p tsconfig.msw3.json（期待結果: TS2353 が2件）
```

`tsconfig.msw3.json` の TS2353 は、`MockProvider` の `onUnhandledRequest` が MSW v3 に無いことを示すもので、**エラーが出るのが期待結果** です。

`../reference/` の型チェックには、依存パッケージを解決するためのシンボリックリンクが必要です。終わったら削除してください（`run-all.sh` は自動で作成と削除を行います）。

```bash
ln -sfn "$PWD/node_modules" ../reference/node_modules
npx tsc -p tsconfig.reference.json
rm ../reference/node_modules
```

### actionlint

`*.yml` がホスト側のシェルで展開されるように、ワークフローのディレクトリへ移動してから実行します。

```bash
# PDF 版（期待結果: 指摘 3件）
(cd pdf-code/workflows && docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -oneline *.yml)

# 訂正版（期待結果: 指摘なし）
(cd ../reference/workflows && docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -oneline *.yml)
```

PDF 版の3件の内訳は次のとおりです。

| ファイル | 内容 |
|---|---|
| `pen-preview.full.yml` | `github.event.pull_request.title` を `run:` に直接埋め込み |
| `update-manual-screenshots.localhost.yml` | `github.head_ref` を `run:` に直接埋め込み |
| `update-manual-screenshots.localhost.yml` | `trap` のダブルクォート（SC2064） |

検証時の actionlint は 1.7.12 です。`latest` タグのバージョンが変わると、結果が変わる可能性があります。

## run-all.sh が行うこと

### 1. 準備

- `fixture/build.sh` でアプリを3通りにバンドルする
- `../reference/node_modules` のシンボリックリンクを作る（終了時に削除）
- 3つのサーバーを起動する（終了時に停止）

| ポート | バンドル | MSW | `worker.start` のオプション |
|---|---|---|---|
| 3101 | `app.msw2.js` | v2 | PDF のまま（`onUnhandledRequest`） |
| 3102 | `app.msw3-pdf.js` | v3 | PDF のまま（`onUnhandledRequest`） |
| 3103 | `app.msw3-fixed.js` | v3 | 修正版（`onUnhandledFrame`） |

### 2. 撮影シナリオ

各シナリオの出力先は `output/run-<シナリオ名>/`、ログは同じ場所の `log.txt` です。

| シナリオ | スクリプト | ポート | 期待結果 |
|---|---|---|---|
| `A-route-msw2` | PDF の `page.route` 版 | 3101 | 3枚。モックデータが写り、03 で `ord-003` の行に赤枠 |
| `B-preview-msw2` | PDF の `?mode=manual` 版 | 3101 | 2枚。固定シード3件が写る |
| `C-preview-msw3-pdf` | 同上 | 3102 | 2枚。固定シード3件が写る（型エラーになる指定も実行時は無視される） |
| `D-preview-msw3-fixed` | 同上 | 3103 | 2枚。固定シード3件が写る |
| `E-reference-route` | 訂正版の `capture-order-guide.ts` | 3101 | 3枚。ネイティブ `<dialog>` 上にも注釈が写る |

A〜D は PDF 版の `highlight.ts` を使うため、`02_create_modal.png` に赤枠は写りません（不具合の再現）。

### 3. 個別の確認

`highlight-edge-cases.ts` は、次の4ケースを PDF 版と訂正版の両方で撮影します。

| ケース | 画像 | PDF 版の期待結果 | 訂正版の期待結果 |
|---|---|---|---|
| `fullPage`（ページ下部の要素） | `fullpage.png` | 注釈が付く | 注釈が付く |
| ネイティブ `<dialog>` | `native-dialog.png` | 注釈が **写らない** | 注釈が **写る** |
| ネイティブ `<dialog>` + `fullPage`（`scrollY=600`） | `native-dialog-fullpage.png` | 注釈が **写らない** | ダイアログ内のボタンに正しく重なる |
| `div` モーダル | `div-modal.png` | 注釈が出る | 注釈が出る |

画像は目視で確認してください。

| 確認 | 出力 | 期待結果 |
|---|---|---|
| エッジケース（PDF 版） | `output/checks-pdf/` | 上の表のとおり。撮影後にオーバーレイが除去される |
| エッジケース（訂正版） | `output/checks-reference/` | 上の表のとおり |
| `route-glob.ts` | 標準出力 | `/api/orders` はマッチ。`/api/orders?page=2` と `/api/orders/ord-001` はマッチしない |
| `ssr-setupworker.mjs msw2` | 標準出力 | `[MSW] Failed to execute` で始まる例外 |
| `ssr-setupworker.mjs msw` | 標準出力 | v3 は Node から `msw/browser` を import できず例外 |

### 結果の確認方法

`run-all.sh` は、途中のシナリオが失敗しても最後まで実行します。失敗したシナリオが1件でもあれば、最後に件数を表示して終了コード 1 で終わり、すべて成功すれば「全シナリオ成功」と表示します。ただし、注釈が写っているかどうかは終了コードでは分かりません。各シナリオの `exit=` の値と `log.txt` に加えて、撮影画像も確認してください。

## 検証用アプリ（fixture）の仕様

| 項目 | 内容 |
|---|---|
| 画面 | `/orders`（`/` も同じ）。検索欄、新規作成ボタン、受注一覧の表、ページ下部のボタン |
| API | `GET` / `POST` `/api/orders`。**「本番DBのデータ」** を返すため、モックが効いていれば画像に写らない |
| モーダル | ネイティブの `<dialog>.showModal()` |
| モック | `?mode=manual` のとき、PDF の `mode.ts` と `browser.v2.ts` を使って MSW を起動 |
| `mockServiceWorker.js` | 各 MSW パッケージ内のファイルをサーバーが配信 |

### data-testid 一覧

| data-testid | 要素 |
|---|---|
| `search-input` | 検索欄 |
| `create-order-button` | 新規作成ボタン |
| `order-row-<id>` | 受注一覧の行 |
| `footer-button` | ページ下部のボタン |
| `order-title-input` | モーダルの案件名入力欄 |
| `submit-order-button` | モーダルの登録ボタン |

`checks/highlight-edge-cases.ts` はこのアプリを使わず、専用の HTML（`top`、`bottom`、`in-dialog`、`in-div-modal`）を読み込みます。

## 注意

- **撮影画像は目視で確認してください。** ネイティブ `<dialog>` の注釈が写らなくてもスクリプトは成功するため、終了コードでは分かりません。
- 検証用アプリは Next.js ではありません。SSR や Hydration の挙動はこの環境では確認できません。
- GitHub Actions のワークフローと Pencil CLI は、この環境では実行しません。
