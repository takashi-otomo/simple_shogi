# 05 GitHub Actions ワークフロー

## このドキュメントについて

PDF に登場する GitHub Actions ワークフロー（マニュアル撮影・`.pen` プレビュー）の整理と、検証結果・訂正版の説明です。

凡例: ✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

関連: [01-overview.md](./01-overview.md) / [06-pencil-cli.md](./06-pencil-cli.md) / [07-corrections.md](./07-corrections.md) / [08-feasibility.md](./08-feasibility.md)

## 1. 概要: ワークフロー5本

| 通称 | ファイル（PDF 書き写し） | PDF | トリガー | 目的 | 外部依存 |
|---|---|---|---|---|---|
| 撮影 v1 | [update-manual-screenshots.v1.yml](./verification/pdf-code/workflows/update-manual-screenshots.v1.yml) | p4–5 | `deployment_status` / `workflow_dispatch` | プレビュー環境を撮影して PR ブランチへコミット | Vercel / Cloudflare Pages などのプレビュー環境 |
| 撮影 v2（完全版） | [update-manual-screenshots.v2.yml](./verification/pdf-code/workflows/update-manual-screenshots.v2.yml) | p19–21 | `deployment_status` / `workflow_dispatch` | 同上（PDF 自身の訂正を反映） | プレビュー環境、任意で `VERCEL_BYPASS_SECRET` |
| 撮影 localhost 版 | [update-manual-screenshots.localhost.yml](./verification/pdf-code/workflows/update-manual-screenshots.localhost.yml) | p26–28 | `pull_request`（`src/**`, `scripts/manual/**`）/ `workflow_dispatch` | CI 内でアプリを起動して撮影・コミット | なし（4ツール最小構成） |
| pen-preview R2/Slack 版 | [pen-preview.full.yml](./verification/pdf-code/workflows/pen-preview.full.yml) | p16–19 | `pull_request`（`**.pen`） | `.pen` を PNG 化して PR と Slack に共有 | Pencil CLI、任意で Cloudflare R2・Slack |
| pen-preview 最小版 | [pen-preview.minimal.yml](./verification/pdf-code/workflows/pen-preview.minimal.yml) | p28–30 | `pull_request`（`**.pen`） | `.pen` を PNG 化して Artifact 保存と PR コメント | Pencil CLI |

## 2. マニュアル撮影ワークフローの変遷

### 2.1 v1（p4–5）

- Vercel / Cloudflare Pages などのデプロイ完了（`deployment_status`）か手動実行で起動し、`Production` 以外の成功したデプロイを撮影します。
- ブランチ名は `github.event.deployment.ref` から取得します。
- 実行するのは `scripts/manual/capture-order-guide.ts` の1本だけで、`git add docs/manual/images/*.png` でステージします。
- ループ防止はコミットメッセージの `[skip ci]` です（p5）。
- `ubuntu-latest` には日本語フォントが無いため `fonts-noto-cjk` を入れます（p5、🟡）。

### 2.2 v2（p19–21）: PDF 自身の訂正を反映

PDF は p12–15 で自身の矛盾 ①〜⑥ を挙げ、p19–21 で反映版を示しています。撮影ワークフローに関係するのは ①②⑥ です。

| 項目 | v1 | v2 |
|---|---|---|
| ステージ対象（訂正①） | `docs/manual/images/*.png` | `docs/manual/images/`（サブディレクトリ込み） |
| 実行スクリプト（訂正②） | 1本を固定指定 | `shopt -s nullglob` と `capture-*.ts` のループ。0本なら終了 |
| ブランチ解決（訂正⑥） | `deployment.ref` | `listPullRequestsAssociatedWithCommit` でオープンな PR の `head.ref` を取得。無ければスキップ |
| ループ防止（訂正⑥） | `[skip ci]` | actor ガード（`github.actor != 'github-actions[bot]'`）と、直前コミット作者を見る `loop-guard` ステップ |
| 多重実行 | 指定なし | `concurrency`（ブランチ名またはデプロイ SHA 単位、`cancel-in-progress: true`） |
| `permissions` | `contents: write` / `pull-requests: write` | `contents: write` / `pull-requests: read` |

①の指摘と訂正は妥当です。ただし p3 の `PREVIEW_URL` 版スクリプトは保存先がフラット構造のまま残っています。②の指摘は正しく、`nullglob` ループによる訂正は静的確認の範囲で妥当です（🟡）。

### 2.3 localhost 版（p26–28）

プレビュー環境を使わず、`pull_request` トリガーで CI ランナー内にアプリを立てます。

1. PR ブランチを checkout し、`loop-guard` で直前コミット作者を確認
2. `npm ci`、Playwright の Chromium、`fonts-noto-cjk` を導入
3. `npm run build`
4. `npm run start` をバックグラウンド起動し、`curl` で `http://localhost:3000` の応答を最大60秒待機
5. `scripts/manual/capture-*.ts` を全件実行
6. `docs/manual/images/` に差分があればコミットして PR ブランチへ push

撮影データの固定方法は [04-api-mocking.md](./04-api-mocking.md) を参照してください。

## 3. pen-preview ワークフロー

Pencil CLI の仕様と、PDF の書き出しコマンドがそのままでは動かない理由は [06-pencil-cli.md](./06-pencil-cli.md) にまとめています。

### 3.1 R2/Slack 版（p16–19）

| 段階 | 内容 |
|---|---|
| 変更検出 | `git diff --name-only --diff-filter=ACMR` で base と head の間の `*.pen` を抽出（削除ファイルは対象外） |
| 書き出し | CLI を導入し、ファイルごとに PNG を `./pen-exports/` へ出力。ファイル名の `/` は `__` に置換（❌ コマンド構文が実在しません） |
| R2 アップロード | `R2_BUCKET_NAME` と `R2_ENDPOINT_URL` が設定されていれば `aws s3 cp --recursive` で `pen-previews/pr-<番号>/<短縮SHA>/` へ |
| Artifact フォールバック | R2 にアップロードしていなければ `upload-artifact`（保持14日） |
| PR コメント | `### 🎨 Pencil UI プレビュー更新` を目印に、既存コメントがあれば更新、無ければ作成。R2 利用時は画像をインライン表示 |
| Slack | `SLACK_BOT_TOKEN` があれば `files.getUploadURLExternal` → `upload_url` へ POST → `files.completeUploadExternal` の3段階でアップロード（🟡） |

この方式は PDF の訂正⑤（p13、孤立ブランチはプライベートリポジトリで画像が表示されず、Git 履歴も肥大化する）を受けた構成です。孤立ブランチ方式の元 YAML は PDF に含まれないため検証できませんが、「プライベートリポジトリの raw URL は認証なしでは表示されない」という一般論は妥当です。

### 3.2 最小版（p28–30）との違い

| 項目 | R2/Slack 版 | 最小版 |
|---|---|---|
| 画像の置き場 | R2（任意）または Artifact | Artifact のみ |
| Slack 投稿 | あり（任意） | なし |
| PR コメント | シェルで本文を生成し `github-script` で投稿 | `github-script` 内で本文を生成して投稿 |
| Secrets | `PEN_DEV_KEY` と任意の R2・Slack | PDF は「`PEN_DEV_KEY` 1つだけ」と記載（p28）。Secret 名が誤り（N2） |

## 4. Secrets

### 4.1 PDF の記載（p21–22）

| シークレット名 | 必須 / 任意 | 用途 |
|---|---|---|
| `PEN_DEV_KEY` | 必須（1番目） | Pencil 有料版の CI/CD 開発者キー |
| `SLACK_BOT_TOKEN` | 任意（推奨） | Slack への画像直接アップロード（`files:write`, `chat:write` 権限） |
| `SLACK_CHANNEL_ID` | 任意（推奨） | 投稿先 Slack チャンネルID |
| `R2_ENDPOINT_URL` | 任意 | Cloudflare R2 の S3 互換エンドポイント（`https://<account_id>.r2.cloudflarestorage.com`） |
| `R2_BUCKET_NAME` | 任意 | プレビュー画像保存用の R2 バケット名 |
| `R2_PUBLIC_BASE_URL` | 任意 | R2 バケットの公開ドメイン（例：`https://previews.example.com`） |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | 任意 | R2 の API トークン（書き込み権限） |
| `VERCEL_BYPASS_SECRET` | 任意（2番目） | Vercel Protection 有効時のバイパス用シークレット |

### 4.2 訂正後

| シークレット名 | 必須 / 任意 | 訂正版での扱い |
|---|---|---|
| `PEN_CLI_KEY` | pen-preview で必要 | `PEN_DEV_KEY` から改名。CLI が読むのは `PEN_CLI_KEY`（または `PENCIL_CLI_KEY`） |
| `SLACK_BOT_TOKEN` / `SLACK_CHANNEL_ID` | 任意 | 訂正版 `pen-preview.yml` が使用 |
| `R2_*` | 任意 | PDF の R2/Slack 版を使う場合のみ。**訂正版には R2 アップロードを含めていません** |
| `VERCEL_BYPASS_SECRET` | 任意 | 訂正版の撮影スクリプトは、環境変数があるときだけ `x-vercel-protection-bypass` を付与します。訂正版ワークフロー（localhost 起動）では渡していないため、プレビュー環境を撮影する構成にする場合は `env` に追加してください |

## 5. 検証結果

### 5.1 静的検査（actionlint 1.7.12、shellcheck 込み Docker）

PDF の YAML 5本に対する指摘は次の3件です。

| 対象 | 指摘 | 影響 |
|---|---|---|
| pen-preview R2/Slack 版 | `github.event.pull_request.title` を `run:` に直接埋め込み | スクリプトインジェクション |
| 撮影 localhost 版 | `github.head_ref` を `run:` に直接埋め込み | スクリプトインジェクション |
| 撮影 localhost 版 | `trap` のダブルクォート（SC2064） | `APP_PID` は設定済みのため機能上は問題なし |

訂正版の2本は actionlint の指摘がありません（🟡）。

**ワークフローは GitHub 上で一度も実行していません。** また、このリポジトリの GitHub リモートには現在アクセスできないため、実行できる環境がありません。

### 5.2 Actions のバージョン

| Action | PDF の指定 | PDF 指定版のランタイム | 最新版（検証時点） | 最新版のランタイム |
|---|---|---|---|---|
| `actions/checkout` | v4 | node20 | v7.0.1 | node24 |
| `actions/setup-node` | v4 | node20 | v7.2.0 | node24 |
| `actions/upload-artifact` | v4 | node20 | v7.0.2 | node24 |
| `actions/github-script` | v7 | node20 | v9.0.0 | node24 |

PDF で使っている入力（`ref` / `fetch-depth` / `node-version` / `cache` / `name` / `path` / `retention-days` / `script`）は、最新版にもすべて存在します。

## 6. 問題点と訂正

番号は [07-corrections.md](./07-corrections.md) と対応します。

| 番号 | 重要度 | 問題 | 影響 | 訂正版での対処 |
|---|---|---|---|---|
| 訂正⑥ | — | PDF の指摘「`deployment.ref` が SHA になる場合がある」と対策（p13–15） | SHA の件は Vercel アカウントが無く ❓。PR を API で解決する対策は `ref` の形式に依存せず妥当。「actor ガードでループ防止」は不正確（N14） | localhost 起動の構成を採用し、`deployment_status` を使わない |
| N14 | 中 | `deployment_status` では `github.actor` がデプロイ状態を作成した主体（例: Vercel の GitHub App）になる | ジョブ先頭の actor ガードが効かない | `pull_request` トリガーに変更し、`loop-guard` ステップのみ残す |
| N15 | 中 | Bot が push した新しい HEAD コミットでは `pull_request` の CI が走らない（PDF は未言及） | 必須チェックが「待機中」のまま残り、マージできなくなることがある | 訂正版でも解消していません。下記 6.1 を参照 |
| N16 | 低〜中 | フォークからの PR は `GITHUB_TOKEN` が読み取り専用で、Secrets も渡らない | 撮影コミットも pen-preview も失敗する | 同一リポジトリの PR に限定 |
| N17 | 中（セキュリティ） | PR タイトル・`head_ref` を `run:` に直接埋め込み。Slack の JSON も文字列連結 | スクリプトインジェクション。タイトルに `"` があると JSON が壊れる | `env` 経由で渡し、`jq` で JSON を生成して `.ok` を確認 |
| N18 | 低 | `trap` がダブルクォート（SC2064） | 機能上の問題はない | シングルクォートに変更 |
| N19 | 低 | v2 は `VERCEL_BYPASS_SECRET` を渡すが、どの撮影スクリプトも読まない（p5 の Tips が反映されていない） | Protection 有効なプレビューを撮影できない | 撮影スクリプト側で、値があるときだけヘッダーを付与 |
| N20 | 中（セキュリティ） | R2 の公開バケット URL は、URL を知っていれば誰でも閲覧できる | p22 の「プライベート環境下での安全な画像ホスティング」と矛盾 | 訂正版は R2 を使わず Artifact に保存。R2 を使うなら署名付き URL や Cloudflare Access 等が必要 |
| N21 | 低 | Actions のバージョンが古い | node20 ランタイムのまま | v7 / v9 に更新 |
| N23 | 低 | `listComments` をページングしない（既定30件） | コメントが多い PR で重複投稿する | `github.paginate` を使用 |

### 6.1 `GITHUB_TOKEN` による push の仕様（N14 / N15）

GitHub の仕様では、`GITHUB_TOKEN` を使った push は、`workflow_dispatch` / `repository_dispatch` を除き、新しいワークフロー実行を起動しません（🟡）。

- **ループについて**: `pull_request` トリガー版では、撮影コミットを push しても再実行されないため、そもそもループしません。訂正版が `loop-guard` を残しているのは、GitHub App トークンなど（PAT を含む）で push する構成に変えた場合に備えるためです。
- **副作用（N15）**: 同じ理由で、Bot のコミットには `pull_request` の CI が走りません。対策は次のいずれかです。
  - GitHub App トークンで push する（この場合は `loop-guard` が必要）
  - 画像はコミットせず、Artifact に置く

## 7. 訂正版ワークフロー

どちらも actionlint の指摘はありませんが、実行していません（🟡）。

### 7.1 [update-manual-screenshots.yml](./reference/workflows/update-manual-screenshots.yml)

localhost 版（p26–28）がベースです。

- フォークからの PR を除外
- ブランチ名を `env`（`TARGET_BRANCH`）経由で渡す
- `trap` をシングルクォートに変更
- `actions/checkout@v7` / `actions/setup-node@v7`、Node 24
- `loop-guard` は、push の認証方式を変えた場合に備えて維持
- `docs/manual/images/` が存在しない場合（撮影スクリプトが0本など）は、`git add` が pathspec エラーになるため、コミットをスキップ

### 7.2 [pen-preview.yml](./reference/workflows/pen-preview.yml)

R2/Slack 版（p16–19）と最小版（p28–30）がベースです。**CLI キーが無いため未実行です。**

- フォークからの PR を除外
- Secret を `PEN_CLI_KEY` に変更
- 書き出しを `pen --in … --export …` に変更し、CLI を `@pen.dev/cli@0.3.22` に固定
- `xvfb` などの導入と `xvfb-run` を削除
- PR タイトルなどの信頼できない値は `env` 経由で渡す
- `actions/checkout@v7` / `setup-node@v7` / `upload-artifact@v7` / `github-script@v9`、Node 24
- 既存コメントの検索に `github.paginate` を使用（目印は `<!-- pen-preview -->`）
- Slack は応答の `.ok` を確認し、JSON は `jq` で生成、フォーム値は `--form-string` で送信
- R2 アップロードは含めない

## 8. `deployment_status`（Vercel 連携）版を使う場合の注意

| 注意点 | 内容 |
|---|---|
| `deployment.ref` の形式 | SHA になる場合があるかは ❓。v2 のようにコミット SHA から PR を解決すれば、形式に依存しない |
| actor ガード | `deployment_status` では効かない（N14）。直前コミット作者を見る `loop-guard` が必要 |
| 再デプロイ | Bot のコミットで Vercel が再デプロイすると、新しい `deployment_status` がループの起点になりうる。`loop-guard` を外さない |
| 認証保護 | `VERCEL_BYPASS_SECRET` を渡し、撮影スクリプトが読むようにする（N19、`x-vercel-protection-bypass` は 🟡） |
| 必須チェック | Bot のコミットに対する CI の扱い（N15）を先に確認する |
