# 08. 再現性・実現可能性の判定

PDF の内容が「記載どおりに再現できるか」「実現できるか」を項目ごとに判定します。指摘番号（N1〜N25）は [07 訂正一覧](./07-corrections.md) を参照してください。

## 判定の凡例

| 記号 | 意味 |
|---|---|
| ✅ | 実際に動かして確認 |
| 🟡 | 仕様・静的検査で確認（未実行） |
| ⚠️ | 条件付きで可 |
| ❌ | そのままでは動かない |
| ❓ | 確認できず |

## 判定の根拠の種類

| 根拠 | 内容 |
|---|---|
| 実行 | 検証用アプリやスクリプトを実際に動かした |
| 型チェック | TypeScript 5.9.3 でコンパイルチェックした |
| 静的解析 | actionlint 1.7.12（shellcheck 込み）などで検査した |
| 資料 | 公式ドキュメントの仕様、npm パッケージの README や中身、型定義を確認した |
| 論理 | コードや仕組みから論理的に判断した |

実行環境は [目次の検証環境](./README.md) のとおりです。撮影の確認は、PDF の想定する Next.js アプリではなく、[検証用の最小アプリ](./verification/README.md) で行いました。

## 項目別判定表

表の「シナリオ A〜E」は [verification/run-all.sh](./verification/run-all.sh) の実行単位です。

### 撮影

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| `highlight.ts` の赤枠・バッジ（通常画面） | p1–3 | ✅ | 実行 | シナリオ A〜D |
| 同（`fullPage: true`、ビューポート外の要素） | p1–3 | ✅ | 実行 | `checks/highlight-edge-cases.ts` |
| 同（`div` で作ったモーダル） | p1–3 | ✅ | 実行 | `checks/highlight-edge-cases.ts` |
| 同（ネイティブ `<dialog>`）PDF 版 | p1–3 | ❌ | 実行（N6） | `output/checks-pdf/native-dialog.png` |
| 同（ネイティブ `<dialog>`）訂正版 | — | ✅ | 実行 | `output/checks-reference/native-dialog.png`、シナリオ E |
| 同（ネイティブ `<dialog>` + `fullPage: true`、`scrollY=600`）訂正版 | — | ✅ | 実行。注釈がダイアログ内のボタンに正しく重なる。PDF 版は同条件でも写らない | `output/checks-reference/native-dialog-fullpage.png` |
| `page.route()` 版の撮影スクリプト（無修正） | p24–26 | ✅ | 実行。3枚撮影でき、モックデータが写る。ただし N7・N8 の条件がある | シナリオ A |
| `?mode=manual` 版の撮影 + MSW v2 | p3–4, p8–11 | ✅ | 実行。固定シード3件が写る | シナリオ B |
| `?mode=manual` 版の撮影 + MSW v3 | p3–4, p8–11 | ⚠️ | 型チェックは TS2353 エラー、実行は可（N11） | シナリオ C（PDF の指定のまま）/ D（`onUnhandledFrame`） |
| `page.clock.setFixedTime` | p31 | ✅ | 型定義で API の存在を確認し、訂正版スクリプトでエラーなく実行。画面の日付表示への効果は未確認 | シナリオ E |

### アプリ側のモック（MSW / Next.js）

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| `mode.ts` の `sessionStorage` によるモード維持 | p14 | ✅（同一ページ内） / 🟡（画面遷移をまたぐ維持） | 実行は検証用アプリの同一ページ内のみ。画面遷移をまたぐ維持は未検証 | シナリオ B〜D |
| `MockProvider` の Hydration Mismatch と訂正 | p11, p13–15 | 🟡 | 論理。Next.js では未実行（副作用は N13） | `verification/pdf-code/src/components/` |
| `setupWorker` の SSR 干渉（矛盾④） | p11, p13 | ✅ | 実行。Node 上で再現 | `checks/ssr-setupworker.mjs` |
| `msw init public/ --save` | p12 | ✅ | 実行。v3 でも `mockServiceWorker.js` が生成され、`package.json` に `msw.workerDirectory` が追記される | `npx msw init public/ --save` |
| `msw/node` で Next.js サーバー側の通信を横取り | p32–33 | ⚠️ | 論理・資料。相性問題が知られており、実プロジェクトでの確認が必要 | — |

### GitHub Actions

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| `update-manual-screenshots` v1 | p4–5 | 🟡 | 静的解析。未実行 | `pdf-code/workflows/update-manual-screenshots.v1.yml` |
| 同 v2（完全版） | p19–21 | 🟡 | 静的解析。未実行（N14・N19 に注意） | `pdf-code/workflows/update-manual-screenshots.v2.yml` |
| 同 localhost 版 | p26–28 | 🟡 | 静的解析で指摘あり（N17・N18）。未実行 | `pdf-code/workflows/update-manual-screenshots.localhost.yml` |
| `pen-preview` R2 / Slack 版（記載のまま） | p16–19 | ❌ | 資料（N1・N2）。静的解析ではスクリプトインジェクションの指摘（N17） | `pdf-code/workflows/pen-preview.full.yml` |
| `pen-preview` 最小版（記載のまま） | p28–30 | ❌ | 資料（N1・N2）。actionlint では検出されない | `pdf-code/workflows/pen-preview.minimal.yml` |
| 訂正版ワークフロー2本 | — | 🟡 | actionlint の指摘なし。未実行 | [reference/workflows/](./reference/workflows/) |
| `deployment.ref` が SHA になるか | p13–14 | ❓ | Vercel アカウントが無く未確認 | — |
| `services:` による使い捨て PostgreSQL | p30–31 | 🟡 | 資料。未実行 | — |

### Pencil / Claude Code

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| Pencil CLI で PNG 書き出し（PDF 記載） | p17, p29 | ❌ | 資料（`@pen.dev/cli` 0.3.22 の README と中身）。N1・N2 | [06](./06-pencil-cli.md) |
| 同（訂正後のコマンド） | — | 🟡 | 資料。未実行（CLI キーが必要） | `pen --in design.pen --export out.png` |
| Pencil 有料版の要否 | p16, p21–23 | ❓ | 料金プランとの関係は未確認（N5） | — |
| Pencil MCP（`.pen` の読み取り・編集） | p12, p23 | ✅ | 実行。このリポジトリの `design/shogi.pen` 作成で使用した実績がある | `design/shogi.pen` |
| Claude Code Skill 形式（`SKILL.md`） | p5–8 | 🟡 | 資料。`allowed-tools` に `Bash` が無いため、できるのはスクリプトの生成までで実行はしない | [03](./03-generate-manual-skill.md) |

### 配信・認証

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| Slack の3段階アップロード | p18–19 | 🟡 | 資料。未実行（N17 の JSON 組み立てに注意） | [訂正版 pen-preview.yml](./reference/workflows/pen-preview.yml) |
| Cloudflare R2 へのアップロードと公開 URL | p16–18 | 🟡 | 資料。未実行。公開 URL は誰でも見られる（N20） | — |
| Vercel の `x-vercel-protection-bypass` ヘッダー | p5 | 🟡 | 資料。未実行 | [訂正版スクリプト](./reference/scripts/manual/capture-order-guide.ts) |

### 全体構成

| 項目 | PDF ページ | 判定 | 根拠 | 再現手順・ファイル |
|---|---|---|---|---|
| 4ツール最小構成（Claude / GitHub Actions / Pencil / Playwright） | p23–30 | ⚠️ | 撮影部分は再現済み。CI の実行と Pencil の書き出しは未実行。記載の Pencil コマンドは訂正が必要 | シナリオ A・E |

## 総合判定

| 問い | 判定 | 結論 |
|---|---|---|
| 再現可能か | ⚠️ | **撮影の中心部分（注釈付き撮影 + API モック）は再現できた。** Pencil の書き出しは記載のままでは動かず、CI は実行していない |
| 実現可能か | ⚠️ | **構成そのものは実現の見込みがある（推測）。** Pencil コマンドの訂正、CI 上での実行確認、セキュリティと運用の指摘への対応が条件になる |

### 再現性（同じ手順で同じ結果が出るか）に関わる要素

複数回実行して画像が一致するかの比較は行っていません。ここでは、結果の安定性に影響する要素を整理します。

| 再現性を高める要素 | 内容 |
|---|---|
| 固定シード | 件数・名称・金額・ID を固定する（`manual-seeds.ts`、撮影スクリプト内のシード） |
| clock の固定 | `page.clock.setFixedTime` で「今日」の表示などを固定する |
| フォント | CI では `fonts-noto-cjk` を導入し、撮影前に `document.fonts.ready` を待つ |
| viewport / DSF の固定 | `width: 1280, height: 800`、`deviceScaleFactor: 2`、`locale`、`timezoneId` |

| 再現性を崩す要素 | 内容 | 対策 |
|---|---|---|
| `networkidle` | 画面の更新完了を保証しない（N7） | `expect(...).toBeVisible()`、`waitForResponse` |
| 固定時間の待機 | 環境の速度に左右される（N25） | 状態を条件にして待つ |
| 実 DB の日時・ID | `NOW()` やランダムな UUID で撮影ごとに差分が出る（p31） | シードに固定値を投入し、撮影ごとにリセットする |

## 未検証事項と、検証に必要なもの

| 未検証事項 | 必要なもの |
|---|---|
| GitHub 上での Actions の実行（push、PR コメント、`services:` を含む） | アクセス可能な GitHub リポジトリ |
| pen-preview の書き出し（認証の要否を含む） | `PEN_CLI_KEY` |
| Slack への投稿 | Bot トークン（と投稿先チャンネル） |
| R2 へのアップロードと公開 URL | R2 バケット |
| Vercel 版（`deployment_status`、`deployment.ref`、バイパスヘッダー） | Vercel プロジェクト |
| `MockProvider` の Hydration、画面遷移をまたぐモード維持 | Next.js プロジェクト |
