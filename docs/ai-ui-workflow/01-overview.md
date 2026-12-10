# 01 全体像: PDF が提案するワークフローの整理

## この文書の位置づけ

`AI駆動開発のUI設計比較.pdf`（Gemini との会話の書き出し、33 ページ）が提案する全体像を整理した文書です。

- 本文と表は **PDF に記載された内容の要約** です（ページ番号付き）。PDF の主張であり、すべてが検証済みという意味ではありません。
- `> 検証メモ:` の引用ブロックは **今回の検証による注記** です。PDF の記載ではありません。

凡例: ✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

> 検証メモ: PDF は会話の **途中から** の抜粋です。冒頭の UI 設計ツール比較そのものと、「pen-previews 孤立ブランチ方式の YAML」は含まれていません。p.22 の「これまでの議論で登場したツール群」の一部（Figma、v0 など）は、根拠となる議論が PDF 内にありません（→ [07 訂正一覧](./07-corrections.md) の N22）。

## PDF の全体フロー

### 全体アーキテクチャ整理（p.12）

| フェーズ | 使用ツール | 目的・役割 | 非エンジニアとの接点 |
|---|---|---|---|
| 0. 要件壁打ち | Claude アーティファクト | 会議中の即席ラフ・振る舞いの確認（使い捨て） | 画面共有 / Publish URL |
| 1. UI設計 | Pencil（有料版） | .pen でのGit管理、Variables統一、GUI微調整 | CI書き出しPNG（Slack通知） |
| 2. 実装 | Claude Code × Pencil MCP | .pen 構造からのコンポーネント生成、data-testid 付与 | — |
| 3. 画面レビュー | プレビュー環境（Vercel等） | 実機ブラウザでの操作感・遷移確認 | ブランチ別プレビューURL |
| 4. マニュアル自動化 | Playwright + Skill + MSW | ?mode=manual の固定データ画面に赤枠付与して自動撮影 | 更新されたMarkdownと画像 |

Figma への置き換えの注記（p.12）:

> ※ 顧客や非エンジニアPMが全画面を俯瞰してコメント承認するプロセスが必須な体制（受託・大規模チーム等）では、フェーズ1を **Figma（+ Figma MCP）** に置き換えます。

> 検証メモ:
> - ❓ 「Pencil の有料版が必要」かどうかは確認できていません。CLI キーは組織の Developer Keys で発行しますが、料金プランとの関係は未確認です（→ [06 Pencil CLI](./06-pencil-cli.md)）。
> - ✅ Pencil MCP（`.pen` を Claude Code から読む・編集する）は実在し、このリポジトリの `design/shogi.pen` 作成で実際に使用しました。
> - ❌ CI での PNG 書き出しは、`@pen.dev/cli` は実在するものの、コマンド構文と Secret 名が PDF の記載と異なります（→ [06 Pencil CLI](./06-pencil-cli.md)）。

## ツールの役割整理

### 全体マップ（開発フロー順、p.22）

| フェーズ | ツール | 主な役割 | 主な利用者 | 主な出力・成果物 |
|---|---|---|---|---|
| ① 要件壁打ち | Claude アーティファクト | 会議中の即席ラフ・操作感のすり合わせ（使い捨て） | 全員（PM・顧客含む） | 動く単一HTML/Reactプレビュー |
| ② UI設計 | Pencil（有料版） | Git管理できるUI設計基盤・Variables統一・GUI微調整 | エンジニア主導チーム | .pen ファイル（設計の正本） |
| ② UI設計（代替） | Figma（+ Make / MCP） | 非エンジニア・顧客との合意形成・全画面コメントレビュー | PM・デザイナー・顧客 | クラウド上のデザインデータ |
| ②〜③ Web特化 | v0（Vercel） | Next.js / Tailwind 前提での本番UIコード直接生成 | エンジニア・PM | Reactコンポーネント・URL |
| ③ 実装・同期 | Claude Code（MCP / Skill） | 設計のコード化、data-testid付与、マニュアル＆撮影コード生成 | エンジニア | フロントエンドコード、Markdown、TS |
| ④ 体験レビュー | プレビュー環境（Vercel等） | ブランチ別の実機確認URL発行・Playwrightの撮影対象環境 | 全員（レビュー用） | ステージング／プレビューURL |
| ④ データ固定 | MSW（?mode=manual） | マニュアル撮影時に毎回同じ画面状態を再現する固定モック層 | エンジニア（裏側制御） | 固定シードデータ応答 |
| ⑤ 自動撮影 | Playwright（+ highlight.ts） | プレビュー画面の自動操作と、赤枠・番号バッジ付き撮影 | CI（自動実行） | マニュアル用PNG画像 |
| 全体自動化 | GitHub Actions | .pen のPNG書き出し、撮影スクリプト一括実行、自動コミット | CI（自動実行） | ワークフロー実行・PR更新 |
| 配信・通知 | Cloudflare R2 / Slack | プライベート環境下での安全な画像ホスティングとレビュー通知 | 非エンジニア・関係者 | PRインライン画像・Slack通知 |

> 検証メモ:
> - ⚠️ R2 の **公開** バケット URL は、URL を知っていれば誰でも閲覧できます。「安全な画像ホスティング」とするには署名付き URL や Cloudflare Access 等が必要です（N20 → [07 訂正一覧](./07-corrections.md)）。
> - MSW の `?mode=manual` と Playwright の撮影の検証結果は [04 API モック](./04-api-mocking.md) と [02 注釈付きスクリーンショット](./02-annotated-screenshots.md) を参照してください。

### UI設計ツール4種のポジション（p.22–23）

PDF は「すべてを導入するのではなく、『誰と・どこまで合意形成するか』で主戦場を選びます」としています。

| ツール | ポジション |
|---|---|
| Claude アーティファクト | 成果物を残さない「ホワイトボード」。要件が曖昧な初回打ち合わせで30秒で動かして認識を合わせる |
| Pencil（有料版） | エンジニア主導チームの「コード直結デザイン基盤」。デザイナー不在でもVariablesで統一感を保ち、GitのPR単位で管理する |
| Figma（+ MCP） | 受託・大規模チームの「全職種の共通言語」。顧客や非エンジニアPMがブラウザ上で俯瞰・コメント承認するプロセスが必須な場合に採用する |
| v0（Vercel） | Webフロントエンド（Next.js等）の「最短ショートカット」。デザインデータを経由せず、動くUIコンポーネントを直接量産する |

### 裏方ツールの役割分担（p.23）

「デザイン変更 → 実装 → レビュー → マニュアル更新」を人手を介さず繋ぐための分業構造とされています。

| ツール | 役割 |
|---|---|
| Claude Code（頭脳・翻訳機） | Pencil MCP / Figma MCP から設計構造を読み取ってUIを実装し、SKILL.md を使ってコンポーネント変更に追従した操作マニュアル（Markdown）とPlaywrightスクリプトを同時生成する |
| GitHub Actions（司令塔） | .pen の更新やプレビュー環境のデプロイ完了をトリガーに、人間がコマンドを打たなくても @pen.dev/cli や Playwright を自動実行する |
| MSW × プレビュー環境（撮影スタジオ） | 通常レビュー時は動的な画面として見せつつ、?mode=manual が付いたときだけ日時・件数・文言を固定し、Playwrightが毎回ブレずに撮影できる環境を提供する |
| Cloudflare R2 × Slack（配達員） | プライベートリポジトリの制限やGit履歴の肥大化を避けながら、非エンジニアが普段見ているSlackやPR画面へ最新のUI画像を届ける |

> 検証メモ: SKILL.md の内容と注意点は [03 generate-manual Skill](./03-generate-manual-skill.md)、ワークフローは [05 CI ワークフロー](./05-ci-workflows.md) を参照してください。

## 4ツール最小構成（p.23–24）

PDF は、コアとなる UI 設計から実装・操作マニュアルの自動撮影までは **Claude・GitHub Actions・Pencil・Playwright** の4つ（＋GitHub標準機能）で実現できるとしています。MSW・Cloudflare R2・Slack・Vercel等のプレビュー環境は、運用を快適にする拡張要素という位置づけです。

### 代替アプローチ（p.23）

| 省くツール | 4ツールのみでの代替方法 | メリット・制約 |
|---|---|---|
| Vercel等のプレビュー環境 | **GitHub Actions 内でアプリを直接起動**。CI上で `npm run build && npm run start` をバックグラウンド起動し、`http://localhost:3000` に対して Playwright を実行する | 外部ホスティング不要でマニュアル撮影まで完結。※ただし「非エンジニアにURLで動く画面を触ってもらう」用途だけは別途ステージング環境が必要 |
| MSW（フロントエンド側のモック層） | **Playwright 標準の `page.route()` を使用**。撮影スクリプト側で `**/api/**` への通信をインターセプトし、固定JSONを返す | フロントエンド本体に MockProvider や ?mode=manual の分岐を一切入れずに済む（本番コードが汚れない） |
| Cloudflare R2 / Slack | **GitHub Actions Artifact + PRコメント**。.pen から書き出したPNGはArtifactに保存し、マニュアル画像はそのままPRブランチへコミットして GitHub の画面上で差分確認する | 外部ストレージの契約・Secrets管理が不要。※非エンジニアがGitHubを見ない場合はSlack通知だけ足すと運用しやすい |

### 最小構成のワークフロー（p.23–24）

| # | ツール | 担当 |
|---|---|---|
| 1 | Claude（アーティファクト / Claude Code） | 要件の壁打ち、Pencil MCP経由でのUI実装、Skillによる操作マニュアル（Markdown）とPlaywright撮影スクリプトの生成 |
| 2 | Pencil（有料版 + @pen.dev/cli） | .pen ファイルでのUI設計、GUI微調整、CIでのPNG書き出し |
| 3 | Playwright | `page.route()` でAPIレスポンスを固定化しつつ、localhost 上のアプリを操作して赤枠・番号バッジ付きスクリーンショットを撮影 |
| 4 | GitHub Actions | PRをトリガーに、.pen のPNG書き出し、アプリのローカル起動、Playwright撮影、マニュアル画像のPRブランチへの自動コミットを一貫実行 |

### 外部ツールを追加する判断ライン（p.24）

まず4ツール最小構成から始め、次の課題が出たタイミングでのみ外部ツールを足すのが、コストと保守性のバランスがよいとされています。

| 出てきた課題 | 追加するもの |
|---|---|
| 「非エンジニアがGitHubを見ないので気づかない」 | Slack（Bot投稿） |
| 「静止画だけでなく、リリース前にブラウザで実際に触って確認したい」 | プレビュー環境（Vercel / Cloudflare Pages等） |
| 「PRコメント上で画像を毎回ダウンロードせず一目で確認したい（プライベートリポジトリ）」 | Cloudflare R2 等 |

> 検証メモ:
> - ✅ `page.route()` 版の撮影スクリプト（無修正）は、検証用アプリで3枚の撮影に成功し、モックデータが写ることを確認しました。ただし `**/api/orders` のパターンはクエリ付き URL やサブパスにマッチしません（→ [04 API モック](./04-api-mocking.md)）。
> - 🟡 GitHub Actions 上での一連の実行はしていません（静的検査のみ → [05 CI ワークフロー](./05-ci-workflows.md)）。
> - ❌ Pencil の PNG 書き出しは PDF のコマンドのままでは動きません（→ [06 Pencil CLI](./06-pencil-cli.md)）。
> - `GITHUB_TOKEN` による push は（`workflow_dispatch` / `repository_dispatch` を除き）新しいワークフロー実行を起動しません。そのため Bot がコミットした HEAD では CI が走らず、必須チェックが「待機中」のまま残ることがあります（N15 → [05 CI ワークフロー](./05-ci-workflows.md)）。

## DB 依存の扱い（p.30–33）

### アーキテクチャ別の可否（p.30）

PDF は、フロントエンドが「どの経路でDBのデータを取得しているか」で対応が分かれるとし、いずれの場合も外部クラウドDBは不要としています。

| アプリの実装パターン | `page.route()` のみで動くか | 理由と推奨アプローチ |
|---|---|---|
| **A. クライアントフェッチ型**（SPA、React Query / SWR、useEffect で /api/... を呼ぶ構成） | 問題なく動く | ブラウザから発火するAPI通信を `page.route()` が横取りするため、CI上にDBを立てる必要がない |
| **B. サーバー直接接続型**（Next.js Server Components / SSR / Server Actions 等がサーバー側から直接DBを叩く構成） | そのままでは動かない | `page.route()` はブラウザ側の通信しか見ないため、サーバー→DB間のクエリは遮断できず接続エラーになる。CI上に使い捨てのDBコンテナを立ててシードデータを投入するのが最も確実 |

> 検証メモ: 🟡 `page.route()` がブラウザ発の通信だけを横取りし、サーバー→DB が対象外であることは、論理的に妥当と判断しました（未実行）。

### `services:` による使い捨て DB（p.30–31）

GitHub Actions の `services:`（ジョブ中だけ Docker コンテナを立てる標準機能）を使い、「DB起動 → マイグレーション → マニュアル用固定シード投入 → アプリ起動 → Playwright撮影」を CI 内で一貫実行する案です。PDF が挙げるメリットは次の2つです。

- **本番コードを汚さない**: アプリ側にモック用の if 分岐を入れる必要がない
- **DBスキーマ変更への追従**: カラム追加やクエリ変更で画面が壊れた場合も、撮影CIが E2E テストを兼ねて検知する

PostgreSQL + Prisma の追加イメージ（p.31）:

```yaml
jobs:
  capture-screenshots:
    if: github.actor != 'github-actions[bot]'
    runs-on: ubuntu-latest

    # CI実行中だけ立ち上がる使い捨てPostgreSQLコンテナ
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: manual_user
          POSTGRES_PASSWORD: manual_password
          POSTGRES_DB: manual_db
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    env:
      DATABASE_URL: postgresql://manual_user:manual_password@localhost:5432/manual_db

    steps:
      # ...（Checkout / Node.js / npm ci 等はそのまま）...

      - name: Run migrations and seed fixed manual data
        if: steps.loop-guard.outputs.skip != 'true'
        run: |
          npx prisma migrate deploy
          npx tsx prisma/seed-manual.ts

      # ...（npm run build → localhost起動 → Playwright実行）...
```

> 検証メモ:
> - 🟡 `services:` で使い捨て PostgreSQL を立て、`prisma migrate deploy` とシード投入をする構成は、仕様上妥当と判断しました（未実行）。
> - ⚠️ ジョブ先頭の `github.actor != 'github-actions[bot]'` は、ループ防止として当てにできません。`deployment_status` イベントでは actor がデプロイ状態を作成した主体になるため、このガードは効きません。`pull_request` トリガーでは、`GITHUB_TOKEN` の push がそもそも新しい実行を起動しません（N14 → [07 訂正一覧](./07-corrections.md)、[05 CI ワークフロー](./05-ci-workflows.md)）。

### DB を使う場合の3つのポイント（p.31–32）

| ポイント | 内容 |
|---|---|
| 1. シードデータの日時・IDを固定する | `created_at` に `NOW()` やランダムなUUIDが入ると、無意味なPNG差分が毎回コミットされる。`prisma/seed-manual.ts` では `2026-12-01T09:00:00Z` のような固定値を投入する。「今日の日付」を表示する画面は `await page.clock.setFixedTime(new Date('2026-12-10T10:00:00+09:00'));` でブラウザの時計も固定する |
| 2. 撮影スクリプト間のデータ汚染を防ぐ | `capture-01.ts` の登録・削除で後続の `capture-02.ts` の初期画面が変わる。各スクリプトの冒頭でシードをリセットする（TRUNCATE + 再投入）か、読み取り系→更新系の順序を固定する |
| 3. 外部API（認証・決済など）だけは `page.route()` と併用する | DBはCI内コンテナで動かし、外部SaaS（Auth0、Stripe、メール送信等）に依存する部分だけ `page.route()` やテスト用環境変数でスタブ化する |

> 検証メモ: 🟡 `page.clock.setFixedTime` は Playwright 1.65 に存在します（型定義で確認）。なお `page.route()` が横取りできるのはブラウザ発の通信だけなので、サーバー側から呼ぶ外部 API は環境変数などでのスタブ化が必要です。

### MSW の通信経路別の適用範囲（p.32）

システムが HTTP 通信（API）を介して DB にアクセスする構成であれば、MSW で DB への依存度を調整できるとされています。ただし MSW がインターセプトできるのは HTTP / GraphQL 通信に限られます。

| データ取得の経路 | MSWでDB依存を切れるか | 使用する仕組み・理由 |
|---|---|---|
| ① ブラウザ → 自社API → DB（SPA / React Query / `fetch('/api/...')`） | 切れる | MSW（`msw/browser`）または Playwright `page.route()` でブラウザの通信を横取りできる |
| ② フロントサーバー（SSR） → 別バックエンドAPI → DB（Next.js + Go/Rails/FastAPI等のマイクロサービス・BFF構成） | 切れる（MSW独自の強み） | `page.route()` はサーバー側通信を見られないが、MSW（`msw/node`）ならNode.js上の `fetch` を横取りできるため、バックエンドもDBも不要になる |
| ③ フロントサーバー（SSR） → DB直接接続（Server Components内でのPrisma / Drizzle / pg クエリ） | 切れない | HTTPではなくDB固有のTCPプロトコル通信になるため、MSWの対象外 |

> 検証メモ:
> - ① ✅ `msw/browser` による固定シードの撮影と、`page.route()` による撮影を確認しました（→ [04 API モック](./04-api-mocking.md)）。
> - ② ⚠️ `msw/node` を Next.js のサーバー側と組み合わせる場合は相性問題が知られており、実プロジェクトでの確認が必要です（未実行）。
> - ③ 🟡 HTTP 以外（DB の TCP プロトコル）が対象外なのは妥当です（未実行）。

### グラデーション運用（p.32）

PDF は、MSW の利点を「全部モック／全部実DB」の二択ではなく、**ハンドラ単位で DB 依存度を段階的に調整できる**ことだとしています。

| 使い方 | 内容 |
|---|---|
| フェーズによる切り替え（UI先行開発 → 結合） | バックエンドやDBスキーマが未完成の段階では全エンドポイントをMSWで固定する。APIが実装できた機能から順にハンドラを外し（`onUnhandledRequest: 'bypass'`）、実DB環境へ切り替える |
| 機能ごとの部分モック（ハイブリッド構成） | コア画面はCI内の使い捨てDBに繋ぎ、「外部決済API」「外部認証」「バッチ集計済みの複雑なダッシュボード数値」など、DBシードで再現しにくい箇所だけMSWで固定値にする |
| ローカル開発・プレビュー・CIでのモック共有 | `page.route()` のモックは自動撮影でしか使えないが、MSWのハンドラはローカル開発・非エンジニア向けプレビューURL・Playwright撮影・単体テスト（Vitest等）で同じ固定データを使い回せる |

> 検証メモ: ⚠️ MSW の最新 v3 では `onUnhandledRequest` が `onUnhandledFrame` に改名されています。PDF は MSW v2 ベースと明記しているので（p.8）、`msw@2` に固定すれば記載どおりの指定で動きます（→ [04 API モック](./04-api-mocking.md)）。

### 直接 DB 接続（パターン③）で依存度を下げる2案（p.32–33）

撮影やプレビューのたびに DB コンテナを立てたくない場合の案です。

| 案 | 内容 |
|---|---|
| 1. API（Route Handlers）経由に寄せる | Server Components から直接 Prisma を呼ばず、クライアントフェッチまたは内部API経由に統一し、MSWでDB依存を切り離せるようにする（パフォーマンスとのトレードオフ） |
| 2. データアクセス層（Repository）で差し替える | `OrderRepository` のようなインターフェースを1枚挟み、`DATA_SOURCE=manual_mock` などの環境変数で「Prisma実装」と「メモリ上の固定シード実装」を切り替える |

> 検証メモ: どちらの案も今回は実装・実行していません。案2はアプリ側に切り替えの仕組みを入れる設計です。

### まとめ: 使い分けの判断軸（p.33）

| 構成 | PDF の推奨 |
|---|---|
| フロントとバックエンドがAPIで分離している構成（BFF / SPA / マイクロサービス） | MSW（browser + node）を導入し、DB依存度の調整と、ローカル開発・プレビュー・マニュアル撮影のモックを一元化する |
| Next.js + Prisma等でサーバーからDBへ直接繋ぐモノリス構成 | MSWではDB接続を止められないため、CIの使い捨てDBコンテナ（`services:`）＋固定シード、または Repository層でのモック切り替えを選ぶ |

## 導入の進め方（p.15–16）

一度に全自動パイプラインを組むと保守コストが先行するため、次の順の段階導入が安全だとされています。

| 段階 | 内容 |
|---|---|
| Phase 1（手動検証） | MockProvider（`?mode=manual`）と `highlight.ts` だけを導入し、ローカル環境で SKILL.md からマニュアルと撮影スクリプトを生成・実行して精度を検証する |
| Phase 2（レビュー連携） | Pencil の `.pen` 更新時に Slack へ PNG を直接投稿する CI を導入し、非エンジニアとの実装前レビューを定着させる |
| Phase 3（マニュアルCI化） | プレビュー環境の `workflow_dispatch`（手動トリガー）で Playwright 撮影CIを運用し、安定したらデプロイ完了フックでの全自動更新に切り替える |

> 検証メモ:
> - Phase 1 を始める前に、ネイティブ `<dialog>` 上では注釈が写らない点に注意してください（✅ 実測。訂正版で解消 → [02 注釈付きスクリーンショット](./02-annotated-screenshots.md)）。
> - Phase 2 の PNG 書き出しは、[06 Pencil CLI](./06-pencil-cli.md) の実際の仕様に合わせる必要があります。
> - 項目ごとの判定は [08 実現可能性](./08-feasibility.md) を参照してください。
