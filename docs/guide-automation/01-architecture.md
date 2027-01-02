# 遊び方ガイド自動生成：アーキテクチャ

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

将棋アプリ（React 19 + TypeScript + Vite）の「遊び方ガイド」を自動生成する仕組みの全体像です。別のプロジェクトで再現するときの地図として読んでください。処理の詳細は [02-how-it-works.md](02-how-it-works.md) にあります。

## 全体像

1 つの内容定義 `frontend/src/guide/content.ts`（定数 `GUIDE`）から、次の 4 つの成果物を作ります。

| 成果物 | 作り方 |
| --- | --- |
| アプリ内の「遊び方」ダイアログ | `GuideDialog.tsx` が `GUIDE` を直接描画する |
| `docs/manual/README.md` | `GUIDE` を Markdown に変換して書き出す |
| 赤枠と丸数字付きの PNG（`frontend/public/guide/images/`） | `GUIDE` の撮影指定に従い、Playwright でアプリを撮る |
| 操作動画の MP4（`frontend/public/guide/videos/`、3 本） | `GUIDE` の `GuideSection.video` に従い、Playwright で録画し、FFmpeg で変換する |

文章、画像のファイル名、撮影する局面、撮影前の操作、赤枠の対象、番号の説明がすべて `GUIDE` にまとまっています（Single Source of Truth）。PNG はアプリ内ダイアログと Markdown の両方から参照されます。

ただし、アプリ本体の画面の文言は `GUIDE` から作られているわけではありません。画面の文言を変えたら `content.ts` も手で直します。章の見出し一覧は、テスト（`content.test.ts`、`e2e/guide.spec.ts`）にも別に書かれています。

## コンポーネント構成

```mermaid
flowchart TB
  subgraph def["内容と局面の定義（frontend/src/guide）"]
    content["content.ts<br>GUIDE"]
    types["types.ts<br>型"]
    scenarios["scenarios.ts<br>SCENARIOS"]
  end

  subgraph app["アプリ（ブラウザ）"]
    main["main.tsx<br>?scenario= を読んで状態を注入"]
    appc["App と AppHeader"]
    dialog["GuideDialog.tsx"]
  end

  subgraph tools["生成スクリプト（Node、frontend/scripts/guide）"]
    capture["capture.ts<br>撮影"]
    highlight["highlight.ts<br>注釈"]
    compare["compare.ts<br>差分の判定"]
    gen["generate-markdown.ts"]
  end

  md["markdown.ts<br>Markdown への変換"]
  png[("public/guide/images/*.png")]
  manual[("docs/manual/README.md")]

  types -.-> content
  scenarios --> main
  main --> appc --> dialog
  content --> dialog
  content --> capture
  content --> gen
  md --> gen
  md -->|"circledNumber"| dialog
  capture -->|"HTTP で開いて操作"| main
  capture --> highlight --> png
  capture --> compare --> png
  gen --> manual
  png --> dialog
  manual -->|"相対パスで参照"| png
```

## データの流れ

```mermaid
flowchart LR
  guide["GUIDE"] -->|"shot.scenario"| url["URL: /?scenario=名前"]
  url --> state["SCENARIOS が作る GameSession と対局履歴"]
  state --> screen["アプリの画面"]
  guide -->|"shot.actions"| screen
  guide -->|"shot.highlights の target"| box["要素の座標"]
  screen --> box
  box --> shot["赤枠と丸数字を重ねて撮影<br>ID.new.png"]
  shot --> cmp{"前の画像との違いは<br>300 画素以下か"}
  cmp -->|"はい"| keep["前の画像を残す"]
  cmp -->|"いいえ、または前の画像がない"| replace["ID.png を置き換える"]
  guide -->|"文章と caption"| outputs["ダイアログと README.md"]
  keep --> outputs
  replace --> outputs
```

## CI の流れ

プルリクエストでは `CI` が動きます。`Update Guide` は、`release/*` への push と、ラベル「撮り直し」の付いたプルリクエストで動きます。

```mermaid
flowchart TB
  pr["プルリクエストの作成・更新"]
  rel["release/* への push"]

  subgraph ug["Update Guide（update-guide.yml）"]
    build["撮影用にビルド<br>VITE_GUIDE_SCENARIOS=true"]
    run["vite preview を起動して npm run guide"]
    diff{"画像か docs/manual に<br>差分があるか"}
    commit["github-actions[bot] がコミットして push"]
    none["何もしない"]
    build --> run --> diff
    diff -->|"ある"| commit
    diff -->|"ない"| none
  end

  subgraph ci["CI（ci.yml）"]
    test["test<br>型チェック・lint・Vitest・ビルド"]
    shard["e2e-shard 9 ジョブ<br>3 ブラウザ × 3 分割"]
    e2e["e2e<br>9 ジョブの結果をまとめる"]
    docker["docker<br>イメージのビルドと起動確認"]
    shard --> e2e
  end

  rel --> build
  pr -->|"ラベル「撮り直し」があるとき"| build
  pr --> test
  pr --> shard
  pr --> docker
```

`CI` は `main` と `develop` への push と、両方に向けたプルリクエストで動きます。ただし、変更したファイルがすべてドキュメント（`*.md`、`docs/`、`.claude/`）のときは、`CI` は動きません（`paths-ignore`）。`Update Guide` を動かす場面の決まりは、[リリースの手順](../release.md#ガイドの撮り直し)にあります。

## 構成要素の一覧

パスは、特記がなければ `frontend/` からの相対パスです。

| ファイル | 役割 | 実行環境 |
| --- | --- | --- |
| `src/guide/types.ts` | 内容定義の型 | ブラウザ / Node |
| `src/guide/config.ts` | 撮影の設定値（画面と動画の大きさ、画像と動画の URL、カメラ・テロップ・字幕） | ブラウザ / Node |
| `src/guide/steps.ts` | 効果音・待ち時間・戦法の場面の撮影・声のクレジットを決める関数 | ブラウザ / Node |
| `src/guide/format.ts` | 丸数字、チャプターの時刻の書式 | ブラウザ / Node |
| `src/guide/timeline.ts` | 録画したときのチャプターの時刻 | ブラウザ / Node |
| `src/guide/content.ts` | ガイドの内容（`GUIDE`） | ブラウザ / Node |
| `src/guide/scenarios.ts` | 撮影用の局面と対局履歴（`SCENARIOS`） | ブラウザ（テストでは Node 上の jsdom） |
| `src/guide/scenarioFromUrl.ts` | `?scenario=` の読み取り | ブラウザ |
| `src/guide/markdown.ts` | Markdown への変換 | ブラウザ / Node |
| `src/guide/GuideDialog.tsx`、`GuideDialog.css` | アプリ内の「遊び方」 | ブラウザ |
| `src/main.tsx` | シナリオの状態を `App` に注入 | ブラウザ |
| `vite.config.ts` | 開発サーバーの `allowedHosts`、Vitest の設定 | Node |
| `scripts/guide/capture.ts` | 撮影の本体 | Node |
| `scripts/guide/highlight.ts` | 赤枠と丸数字を重ねて撮影 | Node（注釈の DOM 操作はブラウザ内） |
| `scripts/guide/compare.ts` | 前の画像との画素比較 | Node（比較はブラウザ内） |
| `scripts/guide/generate-markdown.ts` | `docs/manual/README.md` の書き出し | Node |
| `scripts/guide/capture-video.ts` | 操作動画の録画と MP4 への変換、撮り直しの判定 | Node（FFmpeg を呼ぶ） |
| `scripts/guide/video-overlay.ts` | 動画に写す仮想カーソルと波紋 | ブラウザ内で動く文字列 |
| `scripts/guide/video-manifest.ts` | 定義のハッシュ、`RECORDER_VERSION`、撮り直しの判定 | Node |
| `scripts/guide/encode.ts` | FFmpeg での変換と ffprobe での検査 | Node |
| `frontend/Dockerfile.guide` | `guide` サービスのイメージ（Playwright 公式イメージ + FFmpeg） | 手元 |
| `e2e/guide.spec.ts` | ダイアログとシナリオの E2E テスト | Node（Playwright）/ CI |
| `docker-compose.yml`（リポジトリ直下） | `frontend` と `guide` サービス | 手元 |
| `.github/workflows/update-guide.yml` | 撮り直しとコミット | CI |
| `.github/workflows/ci.yml` | テスト、E2E、Docker の確認 | CI |
| `.claude/skills/generate-manual/SKILL.md` | ガイドを更新するときの手順（Claude Code の Skill） | 手元 |

## 使っている技術とバージョン

| 技術 | バージョン | 指定している場所 |
| --- | --- | --- |
| Node.js | 26.15.0（`engines` は `>=26.15.0`） | `Dockerfile`（`node:26.15.0-alpine`）、workflow、`package.json` |
| React / React DOM | 19.3.1 | `package.json` |
| TypeScript | 6.0.3 | `package.json` |
| Vite | 8.4.2 | `package.json` |
| `@vitejs/plugin-react` | 6.3.1 | `package.json` |
| Playwright（`playwright`、`@playwright/test`） | 1.66.0 | `package.json` |
| Playwright の Docker イメージ | `mcr.microsoft.com/playwright:v1.66.0-noble` | `docker-compose.yml` |
| tsx | 4.23.15 | `package.json` |
| Vitest | 5.1.2 | `package.json` |
| Testing Library（React） | 16.3.3 | `package.json` |
| jsdom | 31.1.0 | `package.json` |
| GitHub Actions | `actions/checkout@v7`、`actions/setup-node@v7`、`actions/upload-artifact@v7`、`ubuntu-latest` | workflow |

Playwright を更新するときは、`package.json` と `docker-compose.yml` のイメージのタグを同じ値にそろえます。

npm スクリプトは次の 3 つです。

```json
"guide:capture": "tsx scripts/guide/capture.ts",
"guide:markdown": "tsx scripts/guide/generate-markdown.ts",
"guide": "npm run guide:capture && npm run guide:markdown"
```

## 実行環境

### 手元（Docker Compose）

```bash
docker-compose up -d
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

| | `frontend` サービス | `guide` サービス |
| --- | --- | --- |
| 用途 | 開発サーバー（`npm run dev`、8080） | 撮影・録画と Markdown 生成、E2E |
| イメージ | `frontend/Dockerfile` の `development` | `frontend/Dockerfile.guide`（Playwright 公式イメージに FFmpeg を足したもの） |
| 起動 | `docker-compose up` | `--profile guide` を指定したときだけ |
| マウント | `./frontend` → `/app` | リポジトリ全体 `.` → `/app`（作業ディレクトリは `/app/frontend`） |
| `node_modules` | 匿名ボリューム | 名前付きボリューム `guide_node_modules` |

- `guide` がリポジトリ全体をマウントするのは、`docs/manual/` にも書き出すためです。`frontend` サービスからは、ホストの `docs/manual/` に書き出せません。
- 接続先は環境変数 `BASE_URL` です。既定は `http://localhost:8080`、`guide` サービスでは `http://frontend:8080` です。
- Vite の開発サーバーが `frontend` というホスト名のアクセスを受け付けるように、`vite.config.ts` で `server.allowedHosts: ['frontend']` を指定しています。
- `guide` サービスには `init: true` と `ipc: host`（Chromium を安定して動かすための Playwright 推奨設定）があります。
- `depends_on` は起動順を指定するだけで、開発サーバーの準備完了は待ちません。先に `docker-compose up -d` で起動しておきます。

### CI

`Update Guide` は Docker を使いません。`ubuntu-latest` に Node.js、Chromium、FFmpeg（`ubuntu-latest` には入っていないので apt で導入し、`.deb` をキャッシュ）を入れ、`VITE_GUIDE_SCENARIOS=true` でビルドしたアプリを `vite preview`（8080）で配信して撮影します。

## 設計の判断と理由

| 判断 | 理由 |
| --- | --- |
| 内容定義を TypeScript にする | アプリ、撮影スクリプト、Markdown 生成が同じものを import できる。シナリオ名や対象の指定を型で検査でき、`button(name)` や `marks(...)` のような補助関数も使える |
| 局面を `?scenario=` で再現する | 撮影のたびに多数の手を画面操作で指さずに、目的の局面を直接開ける。E2E テストでも同じ入口を使う |
| 局面は指し手を順に指して作る | 対局（`Game`）を手で組み立てないので、実際に到達できる局面になる。指せない手があれば例外になる |
| 通常の本番ビルドではシナリオを無効にする | 撮影とテスト用の入口を利用者に公開しないため。有効になるのは開発時か `VITE_GUIDE_SCENARIOS=true` のビルドだけ（なお `main.tsx` は `SCENARIOS` を静的に import しており、コードがバンドルから除かれることを保証する作りではない） |
| 画像を CI で撮る | 文字の描画はフォントなどの環境に左右され、手元（Docker）と CI で差が出る。既存の画像の撮り直しは CI に任せ、撮影環境をそろえる |
| 描画の揺れ程度の違いは無視する | 意味のない画像の差分コミットを防ぐため |
| 注釈は撮影時にページへ重ねる | 画像編集の工程やライブラリが要らず、要素の座標をそのまま使える。撮影後に取り除くのでアプリは変わらない |
| 撮影条件を固定する | 画面サイズ、時刻、ロケール、タイムゾーン、`reducedMotion` を固定して、撮るたびの差を減らす |
| 画像をリポジトリに置く（`public/`） | アプリは `/guide/images/` から配信でき、Markdown は相対パスで GitHub 上に表示できる |
