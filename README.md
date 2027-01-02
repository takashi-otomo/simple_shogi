# シンプル将棋

ブラウザで遊べる将棋アプリです。人どうしでも、CPU とも指せます。詰将棋と、動画付きの遊び方ガイドも入っています。

- **インストールも登録も要りません。** 対局の記録は、使っているブラウザの中だけに残ります。
- **CPU もブラウザの中で考えます。** LLM などの外部のサービスは使いません。
- PC でもスマートフォンでも遊べます。

![シンプル将棋の全体像。画面・操作の流れ・CPU・詰将棋・保存がブラウザの中にあり、同じ将棋のルールの上で動く](docs/images/system/overview.png)

操作の仕方は [遊び方ガイド](docs/manual/README.md) を、動く仕組みは [システムの全体像](docs/system-overview.md) を見てください。

## できること

### 対局する

| 機能 | 内容 |
|---|---|
| 遊び方 | はじめに、ストーリー・対 CPU 戦・対人戦・観戦・詰将棋の 5 つから選ぶ。画面上部の遊び方の名前から、いつでも選び直せる |
| CPU の強さ | レベル 1〜20。人物ごとに決まっている |
| CPU の相手 | 「ストーリー」は「こもれび町」と「澄浜女子高校の文化祭」から選べる。弱い順に 1 人ずつ対戦し、勝つと次の相手が開く。進行は「相手を選ぶ」画面でリセットできる。オンラインの版では、勝ちをサーバーで確かめてから次の相手が開く（[決まり](docs/online-play.md#ストーリーの勝ち進み)）。その人のレベル・平手・時間制限なしで指す。全員に勝つと、早指しと駒落ちの縛りに挑め、勝った人物にバッジが着く。2 つそろった人物には、駒落ちを 1 手 30 秒で指す「達人」に挑める（[設計](docs/story-challenges.md)）。オンラインの版のこもれび町では、すべてのレベルで達人を達成すると、レベル 20 の先の相手が現れる。勝った相手の話と預かった棋譜は、「遊び方」の「人物」で少しずつ読めるようになる。「対 CPU 戦」では、ストーリーで勝った相手と、駒落ちも選んで何度でも指せる。どちらも、負けたら結果の画面から、同じ相手・同じ条件ですぐに挑み直せる。人物ごとに、本来のレベルと得意の戦法（棒銀・四間飛車・雁木・三間飛車・矢倉・居飛車穴熊など 12 種類）か、好きな手（歩・駒取り・角・持ち駒・飛車・桂馬）がある |
| 手番 | 先手・後手・振り駒。自分の駒はいつも手前に置く |
| 駒落ち | 香落ちから十枚落ちまでの 9 種類。CPU とも指せる |
| 持ち時間 | 持ち時間・秒読み・考慮時間（1 分 × 回数）。計り方はチェスクロックとストップウォッチ |
| 指し方 | 駒か持ち駒を押して選び、行き先のマスを押す。マウスや指でつかんで、行き先まで運んでも指せる。行けないマスで離すと、元の場所に戻る |
| ルール | 合法手だけを指せる。詰み・千日手・連続王手の千日手・時間切れを自動で判定する（[判定の決まり](docs/shogi-rules.md)） |
| 補助 | 待った（ストーリーとオンラインの対局では使えない）、利きの表示、駒の動き、直前の手の印、音（どれも画面で分かり、利き・動き・音は切り替えられる） |

### 新しくなったことを知る

| 機能 | 内容 |
|---|---|
| 通知 | アプリの更新、新しく挑めるようになったもの（早指しと駒落ち・達人など）、運営からのお知らせを、画面上部のベル（スマートフォンでは「メニュー」）から見る。読んでいないものがあると「！」が付き、まとめて既読にもできる。端末へのプッシュ通知はない |
| リリースノート | 通知の一覧の上に、いまのバージョンと「リリースノート」がある。前の版の分も見られる |

### 振り返る

| 機能 | 内容 |
|---|---|
| 対局履歴と統計 | 最大 100 件。勝率や平均の手数も出す |
| 再生 | 終わった対局を 1 手ずつ見る |
| 形勢のグラフ | CPU の見方で 1 手ごとの形勢を調べ、「この一手」を示す |
| 棋譜の書き出し | KIF 形式でコピー・保存する |
| 達成 | CPU の各レベルへの勝利や、詰将棋を解いた数などの 26 個 |

### 詰将棋を解く

1〜13 手詰の 220 問があります。難易度は 5 段階で、手数と難易度で探せます。ヒントは 1 手につき 2 段階で、解いた時間も残ります。間違えると、相手が受けを指して、詰まない理由を見せます。

### 学ぶ

アプリの「遊び方」に、操作の説明、駒ごとの動き方の図、20 の戦法の解説、CPU の人物の紹介があります。戦法のほかの章では、左下にいる案内役が、図の番号を順に文で説明します（音声なし）。説明は、途中で止めたり、前へ戻ったりできます。文字の速さは、案内役のそばの歯車の印から、4 つの中で選べます。操作の流れを通して見たいときは、音声つきの動画を使います。案内役は、羊のイトハと、アナウンサーの宮内 京子の 2 人から選べます。説明が要らないときは休ませられます（影だけになり、押すと戻ります）。戦法には、どれも読み上げ付きの動画があります。「閉じる」・Esc キーのほか、ダイアログの外を押しても閉じます。

くわしい動きは [機能仕様](docs/feature-spec.md) に、これからの予定は [計画](docs/roadmap.md) にあります。

## 動かす

必要なのは Docker だけです。

```bash
git clone https://github.com/takashi-otomo/simple_shogi.git
cd simple_shogi
docker compose up -d --build
```

ブラウザで http://localhost:8080 を開きます。止めるときは `docker compose down` です。

公開するときと同じ組み立てと安全の設定で確かめるときは、次のコマンドで動かし、http://localhost:8081 を開きます。止めるときは `docker compose --profile preview stop preview` です。公開先では、HTTPS だけで開くことをブラウザーに 1 日覚えさせます（[くわしい説明](docs/docker-setup.md#公開するときと同じ形で動かす)）。

```bash
docker compose --profile preview up -d --build preview
```

### スマートフォンで開く

同じ Wi-Fi につないだスマートフォンで、`http://<PC の IP アドレス>:8080` を開きます。アドレスバーを隠すと、横向きでも盤が大きくなります。

- **iPhone:** Safari の共有ボタンから「ホーム画面に追加」を選び、できたアイコンから開きます。
- **Android:** Chrome で開き、「メニュー」の「全画面」を「あり」にします。https で公開した場合は、ホーム画面にも追加できます。

動かすには通信が要ります。ホーム画面から開いたときの記録は、ブラウザで開いたときの記録とは別になることがあります。

困ったときは [Docker の説明](docs/docker-setup.md) を見てください。

### 使われ方の記録

公開版では、Google Analytics で使われ方を調べます。手元で動かすときは、測定 ID を渡さない限り何も送りません。送るものは [使われ方の記録](docs/analytics.md) にあります。

## 開発する

進め方の決まりは [CLAUDE.md](CLAUDE.md)、コードを置く場所の決まりは [設計](docs/architecture.md) にあります。作業ブランチを切り、先にテストを書き、PR で main に入れます。

### よく使うコマンド

```bash
docker compose exec frontend npm run test        # 単体テスト
docker compose exec frontend npm run type-check  # 型の検査
docker compose exec frontend npm run lint        # リント（直せるものは直す）
docker compose exec frontend npm run format      # 整形
docker compose exec frontend npm run build       # 本番用のビルド

# ブラウザでの E2E テスト（開発サーバーを動かした状態で）
docker compose --profile guide run --rm guide sh -c "npm ci && npm run test:e2e"

# 文書の図を作り直す（docs/images の SVG を直してから、PNG に書き出す）
docker compose --profile guide run --rm --no-deps guide sh -c "npm ci && npm run docs:figures"

# アプリに載せるリリースノートを、docs/releases から書き出す（frontend/ で、コンテナの外から動かす。npm ci は要らない）
npm run docs:releases

# CPU を将棋所などで使えるソフトにまとめる（使い方は docs/usi-protocol.md）
docker compose exec frontend npm run usi:build

# CPU の読みの WebAssembly を作り直す（frontend/wasm の Rust を直したとき。frontend/ で、コンテナの外から動かす）
npm run wasm:build

# 遊び方ガイドの画像・動画・文書を作り直す
docker compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

E2E テストの全件とガイドの作り直しは時間がかかります。ふだんは CI に任せ、手元では必要なファイルだけを動かします。

### 技術

| 項目 | 使っているもの |
|---|---|
| 画面 | React 19、TypeScript 6、部品ごとの CSS |
| ビルド | Vite 8 |
| テスト | Vitest 5 と Testing Library、Playwright（Chromium・Firefox・WebKit） |
| 整形・リント | Prettier 3、ESLint 10 |
| CPU の計算 | Web Worker |
| 保存 | localStorage |
| 環境 | Docker、Node.js 26.15.0。本番用のイメージは Nginx で配信する |
| 詰将棋の問題作り | Rust（手元だけで使う） |

正確な版は `frontend/package.json` にあります。

### フォルダー

```
frontend/
├── src/
│   ├── domain/          将棋のルール、対局、時計、CPU、詰将棋、記録
│   ├── application/     開始・終局の記録などの流れと、外部の機能の決まり
│   ├── infrastructure/  保存、音、CPU を動かす Web Worker、ファイルの書き出し
│   ├── presentation/    画面の文言と書式
│   ├── components/      画面の部品
│   ├── hooks/           画面と流れをつなぐ処理
│   ├── guide/           遊び方ガイドの内容
│   ├── composition/     どの実装を使うかの選択
│   └── styles/、test/   色と書体、テストの補助
├── e2e/                 ブラウザでのテスト
├── scripts/             ガイドの撮影と録画、CPU の対局テスト、ロゴ
└── public/guide/        ガイドの画像と動画（自動で作る）
design/                  画面のデザイン（Pencil）
docs/                    説明の文書
notebooks/               CPU の対局テストを Google Colab で動かすノートブック
scripts/                 詰将棋の問題作り（Rust）、デザインの依頼の道具
```

### CI

PR を出すと、GitHub Actions が次を行います。

- **CI**: 型・リント・単体テスト・ビルドと、3 種類のブラウザでの E2E テスト。文書だけの変更では動きません。
- **Update Guide**: 遊び方ガイドの画像と動画を撮り直して、同じブランチに足します。動くのは、リリースブランチに push したときと、ラベル「撮り直し」を付けた PR だけです（[ガイドの撮り直し](docs/release.md#ガイドの撮り直し)）。戦法の動画は、指し手や本文を変えたときだけ録り直します。

## 文書の案内

| 知りたいこと | 文書 |
|---|---|
| 全体がどうつながって動くか | [システムの全体像](docs/system-overview.md) |
| 反則・詰み・千日手をどう判定するか | [将棋のルールの判定](docs/shogi-rules.md) |
| CPU がどう考えるか、レベルはどれだけ違うか | [CPU の思考の仕組み](docs/cpu-player.md)、[対局テスト](docs/cpu-test-cases.md) |
| CPU の強さのロジックとコードの対応、外部の検査への依頼 | [CPU の強さのロジック](docs/cpu-strength-review.md) |
| CPU をさらに強くする順番と、3 つのモデルの助言を確かめた結果 | [CPU をさらに強くする計画](docs/cpu-strength-plan.md) |
| CPU の人物 37 人の設定（1 人 1 ファイルのシート）と、絵の作り方・レビュー・人物を足すときのチェック（`npm run docs:characters`、名前の重なりは `npm run names:search`） | [CPU の人物の設定](docs/cpu-characters.md)、[絵の指示書](docs/character-sheets/README.md)、[レビュー](docs/character-sheets/review.md)、[足すとき・変えるとき](docs/character-sheets/adding.md) |
| 将棋の案内役「イトハ」の設定と絵（対局の相手ではない） | [案内役](docs/guide-character.md) |
| 全身で動く 3 人目の案内役の見本と、アプリで動かす方法（公開はしていない） | [全身の見本](docs/guide-character-motion/fullbody/README.md) |
| 3D の案内役を、アプリで動かす方法と、現れる条件 | [3D の案内役](docs/guide-character-motion/three/README.md) |
| CPU の人物をストーリー（世界観ごとの組）で増やすときの観点と、「澄浜女子高校の文化祭」の設定、整合性の検査（`npm run docs:stories`） | [ストーリー](docs/stories/README.md) |
| 将棋所などから CPU を呼ぶ方法と、つなぐ決まり | [USI と CSA](docs/usi-protocol.md) |
| ストーリーを切り替え、順番に相手を開いていく仕様（案） | [ストーリーの切り替え](docs/story-switching.md) |
| 自由対戦の開始画面（いまは使っていない） | [自由対戦の開始画面の設計](docs/free-match-start.md) |
| オンライン対戦をどう作るか（案） | [オンライン対戦の設計](docs/online-play.md) |
| 詰将棋の問題が正しいと、どう確かめたか | [検証](docs/tsume-verification.md) |
| 詰将棋の作り方と、難易度の決め方 | [作り方](docs/tsume-composition.md)、[難易度](docs/tsume-difficulty.md)、[指標](docs/tsume-metrics.md) |
| 機能ごとの細かい動きと、デザインとの対応 | [機能仕様](docs/feature-spec.md) |
| コードをどこに置くか、用語 | [設計](docs/architecture.md) |
| ガイドの画像と動画をどう作るか | [ガイドの手引き](docs/guide-playbook/README.md) |
| デザインをどう直すか | [手順](docs/codex-design-integration/procedure.md) |
| これからの予定 | [計画](docs/roadmap.md) |

## ライセンス

[MIT License](LICENSE)。動画の読み上げは VOICEVOX:冥鳴ひまり、ロゴの字形は Yuji Syuku（SIL Open Font License 1.1）、QR コードは [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT License）を使っています。QR コードは株式会社デンソーウェーブの登録商標です。
