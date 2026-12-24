# シンプル将棋

ブラウザ上で人間同士が将棋を指すことができるシンプルなWebアプリケーション

## 概要

- **目的**: ブラウザ上で人間同士が将棋を指すことができるシンプルなアプリケーションの提供
- **対象ユーザー**: 将棋をオンラインで指したいPCユーザー
- **技術スタック**: React 19 + TypeScript 6（Vue 版から全面移行）
- **ランタイム**: Node.js 26.15.0（`npm audit` で脆弱性 0 件）
- **インフラ**: Docker + Docker Compose
- **デプロイ**: 静的ファイル（Nginx / GitHub Pages）

関連ドキュメント:

- UI デザイン: `design/shogi.pen`（Pencil。画面 01〜19、コンポーネント 22 種。2026-12-11 に実装の見た目と同期。状態ごとのバリアントは「土台パーツ」を参照し、土台の変更が全画面に連動する）
- 機能仕様とデザインの対応: `docs/feature-spec.md`
- React 版の実装設計（API・文言・担当）: `docs/react-design.md`
- 詰将棋の作り方（調査の記録と、このアプリの問題の条件）: `docs/tsume-composition.md`
- 詰将棋の問題の検証の図解（Rust・C++・アプリで何を確かめたか）: `docs/tsume-verification.md`
- 詰将棋の難易度の決め方（5 段階のルールと、世の中の目安の出典）: `docs/tsume-difficulty.md`
- AEL の導入の検討（未導入。効果・変わること・試した結果）: `docs/ael-adoption.md`、手元での試用の記録: `docs/ael-trial-log.md`

## 🎮 機能

### 対局のルール
- ✅ **9×9 の盤と平手の初期配置**、全駒種と成り駒の動き
- ✅ **合法手だけを表示** - 自玉が王手になる手（ピンされた駒の移動など）は除く
- ✅ **成り** - 敵陣に入る・出る手は「成る／成らない」の駒を押して選ぶ。行き所のない駒は自動で成り、通知を出す
- ✅ **持ち駒と駒打ち** - 持ち駒の欄は飛・角・金・銀・桂・香・歩の 7 つの固定の枠に枚数を出し、数が変わっても駒の位置は動かない（0 枚の枠は押せない。なければ「なし」、選んでいれば「選択中」）。二歩・行き所のない段への打ち・打ち歩詰めを禁止。王手中は合駒になるマスだけに打てる
- ✅ **王手と詰み** - 持ち駒による合駒も考慮して詰みを判定し、自動で終局
- ✅ **千日手** - 同じ局面（盤面・持ち駒・手番）が 4 回現れたら引き分け。一方が王手をかけ続けていた場合は、その側の反則負け（連続王手の千日手）
- ✅ **待った** - ヘッダーの「待った」で直前の 1 手を取り消す（取った駒・成り・駒打ちも元に戻る。続けて何手でも戻せる）
- ✅ **投了・初めからやり直す** - どちらも確認ダイアログを経て実行

### 画面
- ✅ **対局開始ダイアログ** - キャンセル後はヘッダーの「対局を始める」で開始
- ✅ **対局時計** - 経過時間、先手・後手それぞれの消費時間と「この手」の考慮時間
- ✅ **対局の設定** - 開始のダイアログの「対局者」で名前を、「持ち時間」で持ち時間（なし・5分〜1時間）・秒読み（なし・10〜60秒）を選ぶ。選んだ時間のルールはボタンのすぐ上に 1 行で出す。持ち時間だけなら切れ負け。設定はブラウザに保存する
- ✅ **棋譜の空欄の案内** - 対局前は「対局を始める」を、対局中で 0 手なら駒の選び方を案内する
- ✅ **盤まわりの配置** - 盤の上下に対局者の帯（側・名前・時計・持ち駒）、盤のすぐ上に手番・王手の状態の行。時計に「消費時間」「残り時間」「秒読み残り」のラベル。右の列に棋譜と、開け閉めできる対局履歴（対局中は最初は閉じる）。1280×720 以上でページを縦にスクロールさせない
- ✅ **対局履歴の見やすさ** - 統計は「勝敗」「終局の理由」「平均」の 3 つにまとめて 9 項目。各記録の操作は「再生」「削除」の文字で示す。開くと棋譜を低くして履歴に高さを回し、統計を出したままでも記録が 3 行（1280×720 では 2 行）見える
- ✅ **持ち時間と時間切れ** - 対局者の欄に残り時間と秒読みを表示し、指す番で残り 10 秒以下なら警告の色。使い切ると時間切れで負け（結果・対局履歴・統計・KIF の「切れ負け」）
- ✅ **音** - 駒を指した音と王手の音（Web Audio で合成）。ヘッダーの「音 あり／なし」で切り替え、保存する
- ✅ **棋譜** - `▲７六歩` `△同銀` `▲２二角成` `▲９三歩不成` `△９五角打` の形式。駒打ちも記録。同じ種類の駒が 2 枚以上同じマスへ動けるときは、[日本将棋連盟の表記方法](https://www.shogi.or.jp/faq/kihuhyouki/)に従って「右・左・直・上・寄・引」を付ける（連盟の例 23 件を先手・後手でテスト）
- ✅ **棋譜の書き出し** - 「棋譜をコピー」で KIF 形式の棋譜をクリップボードへ、「棋譜を保存」で `.kifu`（UTF-8 の KIF）ファイルに保存
- ✅ **対局の再生** - 対局履歴の「再生」で、終わった対局を 1 手ずつ進める・戻す・指定の手数へ飛ぶ（ボタン・スライダー・← →・棋譜の行）。再生中の対局の棋譜も書き出せる。再生の画面も対局と同じ配置（盤の上下に持ち駒の帯、右に棋譜）で、前後の移動は盤のすぐ下にまとめる。対局履歴には指し手の列（`moves`）を保存する。保存前の古い記録は再生できない
- ✅ **対局結果ダイアログ** - 勝者・終局理由・手数・対局時間・両者の消費時間。「盤面を見る」で終局図を確認
- ✅ **対局履歴と統計** - localStorage（キー `shogi_game_history_v2`、最大 100 件）、統計 8 項目（勝率・引き分け・詰み・投了・連続王手の件数・平均手数・平均対局時間）、1 ページ 10 件、1 件削除と全削除（確認ダイアログ付き）。Vue 版の履歴（`shogi_game_history`）は初回に自動で引き継ぐ
- ✅ **利きの表示** - ヘッダーの「利き なし／あり」で、マスごとに先手・後手の利いている駒の数を盤に出す（対局と詰将棋で共通。切り替えは保存する）
- ✅ **詰将棋** - ヘッダーで「対局」と「詰将棋」のモードを切り替える。対局と同じ盤で 1〜13 手詰の 220 問（1・3 手詰は 35 問、5〜13 手詰は 30 問ずつ）を解き、正解・不正解が出る。3 手詰からは相手が自動で応じ、相手の駒が盤の上を動く（対局中に切り替えると、その対局は打ち切る）。難易度は 5 段階で、「1分で解ければ 10級相当」のような目安を付ける。問題ごとに開始のダイアログの「始める」から詰むまでの時間を計り、最短の時間をブラウザに保存する。時間は難易度の目安と並べ、「◎ 優秀」「○ 目安以内」「△ 目安超え」で評価する。次の手のヒントを 2 段階で見られ、使った数も記録する。問題の一覧はダイアログで、手数と難易度で絞り込める（問題が 100〜300 問に増えても崩れない）
- ✅ **遊び方ガイド** - ヘッダーの「遊び方」で開く。同じ内容を [docs/manual/README.md](docs/manual/README.md) にも出力
- ✅ **ダークモード** - OS の設定に従って自動で切り替え
- ✅ **キーボード** - Esc で選択解除、ダイアログは Enter/Esc と Tab のフォーカス循環に対応（Ctrl+R の独自リセットは廃止）
- ✅ **盤を中央に置くレイアウト** - 左に後手の駒台と対局履歴、右に棋譜と先手の駒台。狭い画面では 1 列にし、マスと駒を縮めて盤がはみ出さないようにする
- ✅ **favicon** - 陰影を付けた黄楊の駒に、毛筆の「王」（`frontend/public/favicon.svg`）。字形は Yuji Syuku（SIL Open Font License 1.1）の輪郭を path にしたもので、端末のフォントに左右されない。ヘッダーのロゴ（`Logo` 部品）と Pencil のデザインの `Logo` も同じ絵を使う（決まりは [docs/feature-spec.md](docs/feature-spec.md) の「ロゴ」）
- ✅ **アクセシビリティ** - 盤のマスは「７六 先手の歩」のように読み上げられるボタン、ダイアログは `role="dialog"`

## 🏗️ アーキテクチャ

### ディレクトリ構成
層の分け方・依存の向き・用語は [docs/architecture.md](docs/architecture.md) で決めています。

```
frontend/src/
├── domain/                 # 将棋のルールと対局のモデル
│   ├── shogi/              # 将棋のルール（ほかの区分に依存しない）
│   │   ├── square.ts       # マス（筋・段・符号の変換、盤の大きさ）
│   │   ├── pieces.ts       # 駒の字・名前（王将は先手が「王」、後手が「玉」）
│   │   ├── board.ts        # 初期配置・盤の駒の参照
│   │   ├── movement.ts     # 駒の利きと、マスごとの利きの数
│   │   ├── promotion.ts    # 成りの判定
│   │   ├── rules.ts        # 合法手・駒打ち・王手・詰み・打ち歩詰め
│   │   ├── kifu.ts         # 棋譜の表記（右・左・直・上・寄・引を含む）
│   │   ├── moveCommand.ts, moveCode.ts # 指す手の指定と、指し手の文字列（'7776'・'8822+'・'bishop*55'）
│   │   └── repetition.ts   # 千日手・連続王手の千日手の判定
│   ├── game/               # 対局の集約（指す・待った・投了・時間切れ）、1 手を進める処理、指し手の列からの再生
│   ├── clock/              # 消費時間の積算・残り時間・時間切れの判定
│   ├── record/             # 対局の記録の生成・統計、対局履歴の Repository のインターフェースと件数の上限
│   ├── settings/           # 対局の設定（対局者名・持ち時間）の決まりと、Repository のインターフェース
│   └── tsume/              # 詰将棋の問題（1〜13 手詰の 220 問）と、答えの判定
├── application/
│   ├── gameSession.ts      # 対局の操作の状態（駒の選択・成りの選択待ち・通知。useReducer 用 reducer）
│   ├── startGame.ts, recordFinishedGame.ts, soundForChange.ts  # 開始・終局の記録・鳴らす音
│   ├── kifu/               # KIF 形式の変換と、対局・記録からの書き出し
│   ├── appServices.ts      # アプリが使う外部の機能の一式
│   └── ports/              # 外部の機能のインターフェース（音・利きの表示の設定・時刻・ファイル・クリップボード）
├── infrastructure/         # 外部の機能の実装
│   ├── storage/            # localStorage への保存（履歴・設定・音の設定・利きの表示の設定・詰将棋の最短の時間）と、旧版の履歴の変換
│   ├── audio/              # Web Audio による駒音・王手の音
│   └── browser/            # ファイルの保存とクリップボード
├── composition/            # 実装の選択（ブラウザで動かすときの一式）
├── presentation/           # 画面の文言（手番の表示・通知・結果・確認）、時間と日付の書式、ページ送り
├── hooks/
│   ├── useGameController.ts # 対局の進行と、記録・時間切れ・音のユースケースの呼び出し
│   ├── useGameClock.ts     # 時計に現在時刻を渡し、画面に知らせる
│   ├── useGameHistory.ts   # 対局履歴の状態
│   └── useSound.ts         # 音の再生と切り替え
├── components/             # 部品ごとに .tsx / .css / .test.tsx
│   ├── Board, BoardCell, Piece, Komadai, PlayerPlate
│   ├── AppHeader, Logo, TurnIndicator, Button
│   ├── Dialog, ConfirmDialog, GameStartDialog, PromotionDialog, GameResultDialog, NoticeToast
│   ├── RecordPanel, MoveList, HistoryPanel
│   └── ReplayDialog, KifuExport
├── styles/
│   ├── tokens.css          # design/shogi.pen の変数を CSS 変数にしたもの（ライト／ダーク）
│   └── global.css
├── guide/                  # 遊び方ガイド（内容 content・撮影用シナリオ・型 types・設定値 config・手順の決まり steps・Markdown 生成・GuideDialog）
├── test/                   # テスト設定と盤面ヘルパー
├── App.tsx                 # 画面の組み立て
└── main.tsx                # ?scenario= で撮影用の局面を再現（開発時と撮影用のビルドのみ）

frontend/scripts/guide/     # Playwright による撮影（highlight.ts / capture.ts）と Markdown 出力
scripts/tsume-gen/          # 詰将棋の問題を探して検査する Rust のプログラム（問題を増やすときだけ手元で使う）
frontend/public/guide/images/  # 注釈付きスクリーンショット（自動生成）
frontend/public/guide/videos/  # 操作動画（自動生成）
docs/manual/                # 遊び方マニュアル（自動生成）
docs/guide-automation/      # ガイド自動生成の仕組みの解説（構成・導入手順・運用・ハマりどころ）
docs/redesign/              # 対局画面まわりのリデザインの記録（計画・役割分担・わかった事実・変更前後の比較）
```

### Docker構成
```yaml
services:
  frontend:
    - Node.js 26.15.0（node:26.15.0-alpine）
    - Vite 開発サーバー（ポート 8080）
    - Nginx（プロダクション）
```

## 🚀 クイックスタート

### 環境起動
```bash
# リポジトリをクローン
git clone https://github.com/motowo/simple_shogi.git
cd simple_shogi

# Docker環境を起動
docker compose up -d --build

# ブラウザで http://localhost:8080 を開く
```

### 開発コマンド
```bash
# テスト実行
docker compose exec frontend npm run test

# 型チェック
docker compose exec frontend npm run type-check

# コード品質チェック
docker compose exec frontend npm run lint

# コード整形
docker compose exec frontend npm run format

# プロダクションビルド
docker compose exec frontend npm run build

# ブラウザでの E2E テスト（Playwright。Chromium・Firefox・WebKit）
docker compose --profile guide run --rm guide sh -c "npm ci && npm run test:e2e"
```

## 📖 遊び方ガイドの自動作成

アプリ内の「遊び方」と [docs/manual/README.md](docs/manual/README.md) は、`frontend/src/guide/content.ts` の 1 つの定義から作ります。スクリーンショットは Playwright で撮影し、説明する要素に赤枠と丸数字を付けます。

```bash
# frontend の開発サーバーを起動した状態で、撮影と Markdown 生成を行う
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

- 撮影したい状態は `http://localhost:8080/?scenario=<名前>` で再現します（`src/guide/scenarios.ts`。開発サーバーか `VITE_GUIDE_SCENARIOS=true` のビルドでだけ有効）。
- PR で画面のコードが変わると、GitHub Actions（`.github/workflows/update-guide.yml`）が撮り直して PR ブランチにコミットします。
- Claude Code では Skill `generate-manual` が、画面の変更に合わせて内容定義の更新から撮影までを行います。
- 撮影のたびに注釈（赤枠と丸数字）の品質を検査し、文字にかかるなどの問題がある画像を「要確認」として一覧にします（`frontend/scripts/guide/annotation-report.json`）。自動の配置で直しきれない注釈だけ、内容定義に `adjust`（丸数字の位置・赤枠の余白）を書いて手で直せます。値は `npm run guide:capture -- --only <id> --candidates` の候補の画像で選びます（詳しくは `frontend/scripts/guide/README.md`）。PR では `Update Guide` のジョブの概要に、要確認の画像（警告のある画像と、内容定義が変わった画像）と撮り直した画像の一覧が出ます。
- 操作動画（3 本。字幕とチャプター付き。字幕は盤の上に重ねて、要点は「▶ ガイド」の札付きのテロップとして画面の左上に、どちらも動画に焼き込みます（GitHub で MP4 を開いても見えます）。細かい操作の場面では、カメラが寄って（ズームイン）全体に戻ります（ズームアウト）。読み上げ付き（VOICEVOX:冥鳴ひまり）。録画には VOICEVOX のエンジンが要るので、`guide` サービスと一緒に起動します）も同じ定義から録画します（`npm run guide:video`。FFmpeg が要るので `guide` サービスで実行）。動画はアプリの「遊び方」で再生でき、[docs/manual/README.md](docs/manual/README.md) ではサムネイル画像から MP4 へリンクします。
- 戦法ガイド（20 戦法・236 場面。手順は戦法ごとに複数の出典で確かめ、構成案に出典の表があります）: 「遊び方」の「戦法」の章と `docs/manual/tactics/<id>.md`。アプリの目次は「戦法 → 各戦法 → 場面」の 3 層のツリーで、選んだ戦法だけが開きます。戦法を選ぶとその戦法の冒頭へ移り、場面の上に貼り付く「戦法一覧へ戻る」で一覧に戻れます。説明動画のある戦法（いまは棒銀）は、冒頭に場面ごとのチャプター付きの動画があり、その下に静止画の説明が続きます。動画は戦法の定義から自動で作ります（`frontend/src/guide/tactics/video.ts`）。場面は `frontend/src/guide/tactics/content.ts` に「戦法の指し手（`tactics/sequences.ts`）の何手目の局面か」と注釈（`[cell('７六', '先手の歩'), '７六の先手の歩', 'ポイント']` の形。3 番目は「その番号が何のために大事か」）で書きます。各場面は「説明 → ①②とポイント → 画像」の順に並びます。戦法の構成案は [docs/guide-tactics/](docs/guide-tactics/README.md)、100 枚以上での検証の進め方は [docs/guide-automation/verification/](docs/guide-automation/verification/README.md) にあります。
- 撮影のたびに、注釈の検査を層（配置・対象・見た目・変化）に分けて重ね、段階（エラー・警告・推奨）と優先度を付けます。PR のジョブの概要には、優先度の高い順にサムネイル付きで並び、警告のない画像から抜き出した確認用の画像も出ます。
- 仕組み・導入手順・ハマりどころ・向き不向きは [docs/guide-automation/](docs/guide-automation/README.md) にまとめています。

## 🧪 テスト・品質管理

### テスト
- **113 のテストファイル、3492 件**（Vitest + Testing Library、TDD で先にテストを作成）
- **E2E テスト 203 件 × 3 ブラウザ = 609 件**（Playwright。`frontend/e2e/`。実際のブラウザでクリックして操作する）
  - `game-flow.spec.ts` 対局の流れ（開始・選択・移動・駒取り・成り・強制成り・王手・詰み・待った・投了・初めからやり直す・時計・ダイアログのフォーカス）
  - `rules.spec.ts` ルールと反則（駒打ち・二歩・行き所のない段・打ち歩詰め・王手中の合駒・ピン・王手放置・手番・千日手・連続王手の千日手）
  - `history.spec.ts` 対局履歴（保存と再読み込み・統計・削除・ページ送り・旧版の引き継ぎ・壊れたデータ）
  - `kifu.spec.ts` 棋譜の書き出し（KIF のファイル保存）・対局の再生（ボタン・キー操作・再生しても盤面が変わらない）
  - `settings.spec.ts` 対局の設定（名前・持ち時間の保存）・切れ負けの時間切れ・音の切り替え
  - `attacks.spec.ts` 利きの表示（盤が動かない・札がマスに収まる・切り替えの保存・ヘッダーの収まり）
  - `tsume.spec.ts` 詰将棋（不正解からのやり直し・正解・成りの選択・3 手詰・時間と最短の記録・絞り込み・画面の収まり）
  - `guide.spec.ts` 遊び方ガイド（開閉・目次・画像・操作動画・全シナリオ）
  - `layout.spec.ts` 表示（幅 390〜1920 で横スクロールと盤の重なりがないこと、盤の中央配置、ダークモード、コンソールエラー・失敗したリクエストがないこと、キーボード操作、アクセシビリティ）
  - CI（`.github/workflows/ci.yml`）では、ブラウザ 3 種 × 3 分割の 9 ジョブ（`e2e-shard`）で並列に実行し、`e2e` ジョブで結果をまとめる
  - ブラウザ本体と、ブラウザに必要な OS パッケージ（apt の .deb）は `actions/cache` でキャッシュする。Ubuntu のミラーが遅いと、このダウンロードだけで 10 分以上かかることがあるため
  - 変更がドキュメントだけ（`*.md`、`docs/`、`.claude/`）のときは CI を動かさない
- **ドメイン** - 駒の動き・成り・合法手・駒打ち・詰み・打ち歩詰め・棋譜・対局進行・履歴・書式
- **フック** - 対局時計（fake timers）・対局履歴
- **コンポーネント** - 各部品の表示・操作・アクセシブルな名前
- **統合テスト** - 対局開始から投了・リセット・駒打ち・強制成り・詰み・履歴の削除まで
- **反則の網羅テスト** - 二歩（全 9 筋）・打ち歩詰め・行き所のない駒・王手放置・自殺手とピン・全 14 駒種の動き・二手指しを先手・後手の両方で検証（`rules.fouls.test.ts`、画面操作は `App.fouls.test.tsx`）
- **持ち駒全種のテスト** - 歩・香・桂・銀・金・角・飛を持つときの打てるマス、王手中の合駒、成り駒を取ったときの戻り方（`rules.hand-all.test.ts`）
- **盤の外に出ないこと** - 全駒種を盤の四隅・四辺に置いたときの移動先と、すべての打ち先が盤内であること
- **ランダム対局の不変条件** - シード付き乱数で 30 局・約 5800 手を指し、毎手「自玉が王手のままでない・二歩なし・行き所のない駒なし・駒の総数 40 枚・打ち歩詰めなし・詰み判定が正しい・盤外の手なし」を検証（`rules.invariants.test.ts`）
- **千日手** - 局面キーの一致、4 回目での終局、連続王手の千日手（先手・後手）、両者王手の扱い、履歴・統計・結果ダイアログ（`repetition.test.ts`、`game.test.ts`、`gameSession.test.ts`、`App.test.tsx`）
- **遊び方ガイド** - 内容定義の整合（画像 id の重複、シナリオの存在、番号の連番）、撮影用シナリオの局面、全注釈の対象が画面上で 1 つに決まること（`src/guide/*.test.ts`）

### 品質管理ツール
- **ESLint 10**（flat config）+ typescript-eslint + react-hooks
- **Prettier 3** - 自動コード整形
- **TypeScript 6** - strict モード（typescript-eslint の対応範囲に合わせて 7.x ではなく 6.0 系を採用）

## 📋 開発フロー

### 1. 開発開始
```bash
git checkout main
git pull origin main
git checkout -b feature/新機能名
docker-compose up -d
```

### 2. TDD実装
```bash
# 1. テスト作成
# 2. テスト失敗確認
# 3. 最小限の実装
# 4. テスト通過確認
# 5. リファクタリング
```

### 3. 品質チェック
```bash
npm run lint    # コード品質
npm run format  # コード整形
npm run test    # テスト実行
```

### 4. 完了・マージ
```bash
git add .
git commit -m "feat: 新機能の実装"
git push -u origin feature/新機能名
# プルリクエスト作成
```

## 🔮 今後の開発計画

[docs/roadmap.md](docs/roadmap.md) にまとめています（2026-12-17 時点）。

| フェーズ | 中身 |
| --- | --- |
| 0 整理 | 詰みの判定（持ち駒の合駒）をテストで確かめる |
| 1 棋譜 | 棋譜の正式な表記（右・左・上・引・寄・直）、KIF の書き出し、対局の再生 |
| 2 対局の体験 | 音、持ち時間・秒読み・対局者名 |
| 3 学ぶ機能 | 詰将棋モード、利きの表示、戦法の説明動画の残り 19 本 |
| 4 大きい機能 | 盤と駒のテーマ、AI との対局、オンライン対戦 |

## 📊 完了の定義（DoD）

### 機能要件
- ✅ ブラウザで盤面が表示され、駒がルール通りに動く
- ✅ プレイヤーが交互に操作可能
- ✅ 成り・投了・詰み判定が正しく処理される
- ✅ リセットでゲームを再スタートできる
- ✅ 対局時間が正確に計測される
- ✅ 対局履歴が保存・表示される
- ✅ 対戦開始ダイアログで意図的な対局開始が可能
- ✅ 勝利表示ダイアログから新しいゲームへの自然な遷移

### 技術要件
- ✅ 主要ブラウザ（Chrome, Edge, Firefox）で動作確認済み
- ✅ TypeScript型安全性100%
- ✅ テストカバレッジ90%以上
- ✅ ESLint・Prettier通過
- ✅ レスポンシブデザイン対応

## 🛠️ 技術仕様

| 項目 | 技術・ツール |
|------|-------------|
| **フロントエンド** | React 19.3 + TypeScript 6.0 |
| **ビルドツール** | Vite 8.4 + @vitejs/plugin-react 6.3 |
| **テスト** | Vitest 5.1 + jsdom + Testing Library |
| **コード品質** | ESLint 10 + Prettier 3 |
| **スタイル** | コンポーネントごとの CSS + CSS 変数（デザイントークン） |
| **状態管理** | useReducer（純粋関数の reducer）+ カスタムフック |
| **データ永続化** | LocalStorage |
| **ランタイム** | Node.js 26.15.0 |
| **インフラ** | Docker + Docker Compose |

## 🤝 コントリビューション

### 開発参加方法
1. **Issue作成** - 新機能要望・バグ報告
2. **フォーク** - リポジトリの個人フォーク
3. **ブランチ作成** - feature/改善内容
4. **実装** - TDD + 品質チェック
5. **プルリクエスト** - 詳細な変更説明

### コードスタイル
- **TypeScript必須** - 型安全性の確保
- **TDD実践** - テストファースト開発
- **ESLint準拠** - コード品質標準
- **Prettier使用** - 自動整形

## 📝 ライセンス

MIT License

---

**開発者**: [motowo](https://github.com/motowo)  
**最終更新**: 2025年1月  
**バージョン**: 1.0.0