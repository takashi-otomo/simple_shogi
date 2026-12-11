# 07. 矛盾・誤りと訂正の一覧

`AI駆動開発のUI設計比較.pdf` の矛盾と誤りをまとめます。PDF 自身が挙げた矛盾①〜⑥の評価と、今回の検証で新たに見つけた指摘（N1〜N25）の2部構成です。ページ番号は PDF のものです。

## 一覧の読み方

### 重大度

| 重大度 | 定義 |
|---|---|
| 高 | 記載のままでは動かない |
| 中 | 動くが、誤った結果になる・セキュリティや運用に問題が出る |
| 低 | 軽微な問題、または保守性の問題 |
| 情報 | 修正は必須ではない補足 |

幅があるものは「低〜中」、確認できていないものは「未確定」と書きます。

### 判定記号

✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

判定は **PDF の記載** に対する評価です。括弧内は根拠の種類です（実行・型チェック・静的解析・資料・論理。定義は [08](./08-feasibility.md) を参照）。

## 矛盾・誤りの全体像

| 分類 | 件数 | 主な内容 |
|---|---|---|
| PDF 自身が挙げた矛盾（①〜⑥） | 6 | 保存パス、単一スクリプト実行、Hydration Mismatch、SSR 干渉、孤立ブランチ、`deployment_status` |
| 今回の新規指摘（N1〜N25） | 25 | Pencil CLI の構文と Secret 名、ネイティブ `<dialog>`、待機条件、スクリプトインジェクションなど |

特に先に直すべきものは次のとおりです。

- **高**: N1（Pencil CLI のコマンドが実在しない）、N2（Secret 名が CLI に読まれない）
- **セキュリティ**: N17（`run:` への直接埋め込み）、N20（R2 公開 URL）

## PDF 自身が挙げた矛盾①〜⑥の評価

| # | PDF の指摘（ページ） | PDF の訂正 | 今回の評価 |
|---|---|---|---|
| ① | 画像の保存パスが不一致。撮影スクリプトと YAML はフラット構造、SKILL.md は `<feature-name>/` のサブディレクトリ構造（p12–13） | サブディレクトリ構造に統一し、`git add docs/manual/images/` に変更 | 🟡（静的）指摘は正しく、訂正も妥当。ただし p3 の `PREVIEW_URL` 版スクリプトはフラットのまま残っている |
| ② | YAML が単一の撮影スクリプトしか実行しない（p13） | `scripts/manual/capture-*.ts` をループ実行する | 🟡（静的）指摘は正しい。`nullglob` を使うループの訂正は妥当 |
| ③ | `MockProvider.tsx` で Hydration Mismatch が起きる（p13） | `NEXT_PUBLIC_ENABLE_MANUAL_MOCK` が有効になり得る環境では初期値を `false` に揃え、`useEffect` 内で判定する（p14–15） | 🟡（論理）指摘は論理的に正しい。Next.js 上では未実行。訂正版には副作用がある（N13） |
| ④ | `browser.ts` のトップレベルの `setupWorker` が SSR に干渉する（p13） | モード判定を `src/mocks/mode.ts` に分離し、`browser.ts` は `useEffect` 内で動的 import する（p14–15） | ✅（実行）指摘は正しい。Node で MSW v2 は例外、v3 は `msw/browser` を import できない |
| ⑤ | 孤立ブランチ `pen-previews` 方式は、プライベートリポジトリでは画像が表示されず、Git 履歴も肥大化する（p13） | Slack への直接アップロード、または Cloudflare R2 / S3 | ❓ 元の YAML が PDF に無く検証できない。「プライベートリポジトリの raw URL は認証なしで表示されない」という一般論は妥当 |
| ⑥ | `deployment.ref` がコミット SHA になる場合がある。`[skip ci]` は他の CI までスキップする（p13–14） | ブランチ名を API などで解決し、ループ防止は `github.actor != 'github-actions[bot]'` などで行う | ❓ `deployment.ref` の形式は Vercel アカウントが無く未確認。`listPullRequestsAssociatedWithCommit` で PR を解決する訂正は `ref` の形式に依存しないので妥当（🟡）。`github.actor` によるループ防止は不正確（N14） |

## 今回の新規指摘 N1〜N25

### Pencil CLI（N1〜N5）

| # | 重大度 | 該当箇所 | 内容 | 訂正 | 判定 | 詳細 |
|---|---|---|---|---|---|---|
| N1 | 高 | p17, p29 | `npx @pen.dev/cli export "$file" --format png --output ...` は実在しない構文 | `pen --in "$file" --export out.png` | ❌（静的） | [06](./06-pencil-cli.md) |
| N2 | 高 | p16, p21, p28 | Secret 名 `PEN_DEV_KEY` は CLI に読まれない。p21 の Secrets 表と p28 の「必要なシークレットは `PEN_DEV_KEY` 1つ」も誤り | `PEN_CLI_KEY`（または `PENCIL_CLI_KEY`） | ❌（静的） | [06](./06-pencil-cli.md) |
| N3 | 低 | p17, p29 | `xvfb` / `libgbm1` / `libnss3` / `libasound2t64` の導入と `xvfb-run` は不要と考えられる（README はヘッドレス描画と記載し、CLI は `xvfb` を参照しない） | 追加パッケージと `xvfb-run` を外す | ⚠️（静的） | [06](./06-pencil-cli.md) |
| N4 | 中 | p17, p29 | CLI の既定の書き出しは「中身のある最初のページ」だけ。PDF は 1ファイル = 1 PNG で全画面が出る前提 | `--export-node <pageId>` で1ページずつ書き出す | ⚠️（静的） | [06](./06-pencil-cli.md) |
| N5 | 未確定 | p16, p21–23 | 「Pencil 有料版（Pro / Ultra）が必要」は未確認 | CLI キーは組織設定の「Developer Keys」で発行する。料金プランは別途確認 | ❓ | [06](./06-pencil-cli.md) |

### 撮影（N6・N7・N24・N25）とモック（N8〜N13）

| # | 重大度 | 該当箇所 | 内容 | 訂正 | 判定 | 詳細 |
|---|---|---|---|---|---|---|
| N6 | 中 | p1–3（撮影対象は p3–4, p26） | ネイティブ `<dialog>.showModal()` の上には注釈が写らない（top layer は `z-index` で越えられない） | `:modal` を検出したら `popover` で top layer に載せる（[訂正版 highlight.ts](./reference/scripts/manual/highlight.ts)） | ❌（実行） | [02](./02-annotated-screenshots.md) |
| N7 | 中 | p3, p7, p26 | `networkidle` は Playwright 公式で DISCOURAGED。特に登録後の `waitForLoadState('networkidle')` は、到達済みなら即座に戻るため POST と再描画を待つ保証がない。検証用アプリでは応答が速く偶然成功した | `expect(...).toBeVisible()` と `waitForResponse` で待つ | ⚠️（資料・論理） | [02](./02-annotated-screenshots.md) |
| N8 | 中 | p25 | `page.route('**/api/orders')` はクエリ付き URL やサブパスにマッチしない | クエリは正規表現 `/\/api\/orders(\?.*)?$/` で対応。サブパスは必要に応じて別途登録する | ⚠️（実行） | [04](./04-api-mocking.md) |
| N9 | 低 | p9, p25 | 採番の桁崩れ。`page.route` 版の `ord-00${n}` と `ORD-2026-010${n}` は10件目以降で `ord-0010` / `ORD-2026-01010` になる。MSW 版の `ord-00${...}` も同様 | `padStart` で桁数を固定する | ⚠️（論理） | [04](./04-api-mocking.md) |
| N10 | 中 | p9, p24–26 | シード件数が不一致（MSW 版は3件で登録後は `ord-004`、`page.route` 版は2件で登録後は `ord-003`）。撮影手順03は `order-row-ord-003` を固定参照するため、MSW 版のシードと組み合わせると要素は見つかるが、登録した行ではなく既存の `ord-003` 行に赤枠が付く（誤った画面のまま成功する）。コード読み取りによる判断で、この組み合わせは未実行 | API 応答の `id` を使う | 🟡（論理・未実行） | [04](./04-api-mocking.md) |
| N11 | 低 | p11, p15 | 最新の MSW v3 では `onUnhandledRequest` が `onUnhandledFrame` に改名（型エラー。実行時は無視され、既定の warn になる） | PDF の前提どおり `msw@2` に固定するか、`onUnhandledFrame` に書き換える | ⚠️（型チェック・実行） | [04](./04-api-mocking.md) |
| N12 | 中 | p12 | 「Server Components では `manualSeedStore` を直接返す分岐を入れる」案は、モジュール単位の可変状態がサーバーの全リクエストで共有され、撮影中の登録データが他の閲覧者に混ざる。本番コードに分岐が入り、p23 / p26 / p33 の「本番コードを汚さない」方針とも矛盾する | サーバーで共有される可変ストアは使わない。CI の使い捨て DB などを検討する | ⚠️（論理） | [04](./04-api-mocking.md) |
| N13 | 低 | p14–15 | 訂正版 `MockProvider` の副作用。開発環境と `NEXT_PUBLIC_ENABLE_MANUAL_MOCK=true` のプレビューでは、manual モードでない通常閲覧でも SSR 出力が常に `null` になる（ハイドレーション後に描画） | この挙動を許容するか判断する。`reference/` に差し替えコードは無い | ⚠️（論理） | [04](./04-api-mocking.md) |
| N24 | 情報 | p1–3 | `fullPage: true` で注釈がずれる懸念は **指摘不要**（ビューポート外 y≈1850 の要素にも正しく付くことを実測） | 不要 | ✅（実行） | [02](./02-annotated-screenshots.md) |
| N25 | 低 | p3 | `highlight.ts` は固定 150ms 待機で、Web フォントの読み込み完了を待たない | `document.fonts.ready` と2フレーム待ち。撮影失敗時も `finally` でオーバーレイを除去する | ⚠️（論理） | [02](./02-annotated-screenshots.md) |

### CI / 配信（N14〜N21・N23）

| # | 重大度 | 該当箇所 | 内容 | 訂正 | 判定 | 詳細 |
|---|---|---|---|---|---|---|
| N14 | 中 | p14–15, p19 | `deployment_status` の `github.actor` はデプロイ状態を作成した主体（例: Vercel の GitHub App）で、`github-actions[bot]` にならない。ジョブ先頭の actor ガードは効かない。また `GITHUB_TOKEN` による push は新しいワークフロー実行を起動しない（`workflow_dispatch` / `repository_dispatch` を除く）ので、`pull_request` トリガー版はそもそもループしない | `deployment_status` 版で実際に効くのは、直前コミットの作者を見る `loop-guard` ステップ（p20） | ⚠️（資料） | [05](./05-ci-workflows.md) |
| N15 | 中 | p20–21, p27–28 | N14 の仕様の副作用。Bot が push した新しい HEAD コミットでは `pull_request` の CI が走らず、必須チェックが「待機中」のままマージできなくなることがある。PDF は未言及 | GitHub App トークンで push する（この場合は `loop-guard` が必要）か、画像はコミットせず Artifact に置く | ⚠️（資料） | [05](./05-ci-workflows.md) |
| N16 | 低〜中 | p16–19, p26–30 | フォークからの PR では `GITHUB_TOKEN` が読み取り専用になり Secrets も渡らないため、撮影コミットも pen-preview も失敗する | 同一リポジトリの PR に限定する | ⚠️（資料） | [05](./05-ci-workflows.md) |
| N17 | 中 | p18–19, p26–28 | PR タイトルや `head_ref` を `run:` に直接埋め込んでいる（スクリプトインジェクション）。Slack の `completeUploadExternal` の JSON も文字列連結で、タイトルに `"` が入ると壊れる | `env` 経由で渡し、`jq` で JSON を生成して `.ok` を確認する | ⚠️（静的） | [05](./05-ci-workflows.md) |
| N18 | 低 | p27 | `trap` のダブルクォートで SC2064 警告。`APP_PID` は設定済みなので機能上の問題はない | シングルクォートにする | ⚠️（静的） | [05](./05-ci-workflows.md) |
| N19 | 低 | p5, p21 | v2 の YAML は `VERCEL_BYPASS_SECRET` を渡すが、どの撮影スクリプトも読まない（p5 の `extraHTTPHeaders` の説明がテンプレートに反映されていない） | 環境変数があるときだけ `x-vercel-protection-bypass` を付ける（[訂正版スクリプト](./reference/scripts/manual/capture-order-guide.ts)） | ⚠️（静的） | [05](./05-ci-workflows.md) |
| N20 | 中 | p13, p16–18, p22 | R2 の公開バケット URL は、URL を知っていれば誰でも見られる。p22 の「プライベート環境下での安全な画像ホスティング」という位置づけと矛盾する | 署名付き URL や Cloudflare Access などで保護する | ⚠️（資料） | [05](./05-ci-workflows.md) |
| N21 | 低 | p4–5, p16–21, p26–30 | Actions のバージョンが古い。`checkout@v4` / `setup-node@v4` / `upload-artifact@v4` / `github-script@v7` は node20 ランタイム | `checkout@v7` / `setup-node@v7` / `upload-artifact@v7` / `github-script@v9`（node24） | ⚠️（静的） | [05](./05-ci-workflows.md) |
| N23 | 低 | p18, p30 | PR コメント更新で `listComments` をページングしない（既定30件）。コメントが多い PR では既存コメントを見つけられず重複投稿する | `github.paginate` を使う | ⚠️（資料） | [05](./05-ci-workflows.md) |

### 資料全体（N22）

| # | 重大度 | 該当箇所 | 内容 | 訂正 | 判定 | 詳細 |
|---|---|---|---|---|---|---|
| N22 | 情報 | 全体、p22 | PDF は会話の途中からの抜粋で、比較元の議論と孤立ブランチ YAML が含まれない。p22「これまでの議論で登場したツール群」の一部（Figma、v0 など）の根拠は PDF 内に無い | 必要なら元の会話を確認する | ❓ | [01](./01-overview.md) |

## 訂正版コードの対象範囲

[reference/](./reference/) にあるのは `highlight.ts`、`capture-order-guide.ts`、ワークフロー2本です。

- `highlight.ts` と `capture-order-guide.ts` は検証用アプリで実行済みです（✅）。
- ワークフロー2本は actionlint の指摘が無いことを確認しただけで、GitHub 上では実行していません（🟡）。
- 訂正版の `update-manual-screenshots.yml` も `GITHUB_TOKEN` で画像をコミットするため、**N15 は解消していません**。
- `MockProvider` などアプリ側のコード（N11〜N13）の差し替え版はありません。

## 重大度別の件数（N1〜N25）

| 重大度 | 件数 | 番号 |
|---|---|---|
| 高 | 2 | N1, N2 |
| 中 | 10 | N4, N6, N7, N8, N10, N12, N14, N15, N17, N20 |
| 低〜中 | 1 | N16 |
| 低 | 9 | N3, N9, N11, N13, N18, N19, N21, N23, N25 |
| 情報 | 2 | N22, N24（指摘不要） |
| 未確定 | 1 | N5 |
| **合計** | **25** | |
