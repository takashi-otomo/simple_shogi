# システムの全体像

シンプル将棋が、何を、どんな決まりで動かしているかの説明です。操作の仕方は [遊び方ガイド](manual/README.md)、機能の一覧は [`feature-spec.md`](feature-spec.md)、コードの置き場所の決まりは [`architecture.md`](architecture.md) にあります。

## 1. ひとことで言うと

**ブラウザの中だけで動く将棋アプリです。** 対局のルール、CPU の思考、詰将棋の判定、記録の保存を、すべて利用者のブラウザの中で行います。対局の内容を外へ送る処理はありません。外から読み込むのは、アプリのファイルと、画面の書体（Google Fonts）だけです。

![画面・操作の流れ・CPU・詰将棋・保存は、すべて利用者のブラウザの中にある。操作の流れは局面を Web Worker に渡し、指し手と点を受け取る。どれも、同じ「将棋のルールと対局」の上で動く](images/system/overview.png)

この図で大事なのは、**将棋のルールが 1 か所にしかない**ことです。人の手も、CPU の手も、詰将棋も、棋譜の再生も、同じルールの判定（`domain/shogi`・`domain/game`）を通ります。

## 2. 部品と、くわしい説明の場所

| 部品 | すること | コード（`frontend/src/`） | くわしい説明 |
|---|---|---|---|
| 将棋のルール | 指せる手、成り、王手、詰み、千日手 | `domain/shogi`・`domain/game` | [`shogi-rules.md`](shogi-rules.md) |
| 時計 | 持ち時間、秒読み、考慮時間、時間切れ | `domain/clock` | この文書の 5 |
| CPU | 指し手を選ぶ、投了を決める | `domain/cpu` | [`cpu-player.md`](cpu-player.md) |
| 形勢のグラフ | 終わった対局を 1 手ずつ調べる | `domain/cpu/analysis.ts` | [`cpu-player.md`](cpu-player.md#形勢を調べる207) |
| 詰将棋 | 問題を出し、答えを判定し、受けを見せる | `domain/tsume` | [検証](tsume-verification.md)・[作り方](tsume-composition.md)・[難易度](tsume-difficulty.md) |
| 記録と達成 | 対局履歴、統計、達成、次の相手のすすめ | `domain/record` | この文書の 6 |
| 遊び方ガイド | 画像・動画・戦法の説明 | `guide`、`frontend/scripts/guide` | [`guide-playbook/`](guide-playbook/README.md) |

アプリに入らない、開発のときだけ使う道具もあります。

| 道具 | すること | 場所 |
|---|---|---|
| 詰将棋の問題を探して検査するプログラム（Rust） | 問題を作り、余詰などを調べる | `scripts/tsume-gen` |
| CPU どうしの対局テスト | レベルの差や、駒落ち・持ち時間の設定を測る | `frontend/scripts/cpu`、[`cpu-test-cases.md`](cpu-test-cases.md) |
| ガイドの撮影と録画 | 画面を撮り、赤枠を付け、動画を作る | `frontend/scripts/guide` |

## 3. 人が 1 手を指してから、画面に出るまで

![人が駒を押すと、ルールが合法な移動先を示し、移動先を押すと手を確かめ、盤を描き直す。成るかどうかを選べるときは先に聞く。指した後に、詰み・指せる手がない・千日手の順に調べる](images/system/move-flow.png)

- **局面は書き換えません。** 1 手ごとに新しい局面を作ります。待ったで正しく戻せるのは、直前の手の記録から前の局面を作れるためです。
- **合法でない手は、画面で防ぎ、対局でも断ります。** 画面が間違って送っても、`playMove` が受け付けません。
- 終局すると、画面の側（`useGameController`）が対局の記録を 1 回だけ作り、履歴に足します。観戦の対局は記録しません。

## 4. CPU が指すまで

![残り時間から使う時間を決め、Web Worker で短い詰み・先読み・投了の順に考え、0.7 秒たつまで待って指す。対局が変わったときや答えがないときの備えもある](images/system/cpu-turn.png)

- **待っている間に対局が変わったら**（待った・投了・時間切れ）、考えるのを止め、遅れて届いた手は捨てます。
- **Worker が動かないとき**や 30 秒たっても答えがないときは、画面の側で 1 手だけ読んで代わりに指し、そのことを知らせます。
- CPU にも、人と同じ `playMove` の検査がかかります。

レベルごとの読み方、クセ、投了の条件は [`cpu-player.md`](cpu-player.md) にあります。

## 5. 時計

時計は、使った時間をミリ秒で足し、「いまの残り」を計算します（`domain/clock/timeControl.ts`）。

![持ち時間、秒読み、考慮時間を順に使い、なくなると時間切れで負け。1 手に 1 分 25 秒使うと、チェスクロックは 1 分 25 秒、ストップウォッチは 1 分減る](images/system/clock.png)

| 計り方 | 持ち時間から引く分 |
|---|---|
| チェスクロック | 使った時間をすべて引く |
| ストップウォッチ | 1 手ごとに、1 分未満を切り捨てて引く |

- 画面に出す残り時間は、秒に切り上げた値です。
- 持ち時間も秒読みも「なし」なら、使った時間を記録するだけで、時間切れにはなりません。
- 時間切れで負けるのは、手番の側だけです。指した直後に時間切れの知らせが遅れて届いても、相手の負けにはなりません。

## 6. 保存するもの

すべてブラウザの localStorage に置きます。ブラウザのデータを消すと、なくなります。ほかの端末には移りません。

| 内容 | キー |
|---|---|
| 対局履歴（最大 100 件。指し手、消費時間、調べた形勢も含む） | `shogi_game_history_v2` |
| 達成（履歴を消しても残る） | `shogi_achievements_v1` |
| ストーリーの進み（勝った人物。履歴を消しても残る） | `shogi_story_progress_v1` |
| 対局の設定（名前・持ち時間・相手・観戦の速さなど） | `shogi_game_settings_v1` |
| 詰将棋の最短の時間と、使ったヒントの数 | `shogi_tsume_best_times_v1` |
| 音・利き・動きの切り替え | `shogi_sound_v1`・`shogi_attack_display_v1`・`shogi_move_animation_v1` |
| 「遊び方」の案内役、休ませているか、文字の速さ | `shogi_guide_helper_v1`・`shogi_guide_helper_resting_v1`・`shogi_guide_speed_v1` |

Vue 版のころの履歴（`shogi_game_history`）は、はじめて開いたときに引き継ぎます。

## 7. 正しさをどう確かめているか

| 確かめ方 | 何が分かるか | 場所 |
|---|---|---|
| ルールの単体テスト | 反則・成り・詰み・千日手が決まりどおりか | `domain/shogi/*.test.ts`・`domain/game/*.test.ts` |
| 無作為の対局 | どの局面でも、二歩や王手放置などが起きないか | `rules.invariants.test.ts` |
| 別のプログラムとの照合 | 詰将棋の局面で、アプリと Rust の合法手が同じか | [`tsume-verification.md`](tsume-verification.md#6-rust-と-c) |
| CPU の対局テスト | レベルが上がるほど強いか | [`cpu-player.md`](cpu-player.md#強さ201) |
| ブラウザの E2E テスト | 実際の画面で操作できるか（3 種類のブラウザ） | `frontend/e2e` |
| 依存の向きの検査 | ルールのコードが、画面や保存先に頼っていないか | [`architecture.md`](architecture.md#依存の向きの検査) |

## 8. このアプリがしないこと

- 持将棋と入玉宣言の判定（[`shogi-rules.md`](shogi-rules.md#6-公式の規則との違い)）
- 通信での対局
- LLM などの外部のサービスを使った思考
- CPU の強さを、人の段級位で示すこと（比べる根拠となる測定がないため）
