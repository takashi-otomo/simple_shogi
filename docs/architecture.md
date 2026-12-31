# 設計: 層と依存の向き

`frontend/src` の置き場所と依存の向きの決まりです。ほかの文書と食い違うときは、この文書が優先します。アプリが何をどう動かしているかは [`system-overview.md`](system-overview.md) にあります。
決めた経緯と作業の一覧は、親 Issue [#113](https://github.com/takashi-otomo/simple_shogi/issues/113) にあります。

この決まりから外れている所は、[既知の逸脱](#既知の逸脱) に書きます。新しいコードは、はじめからこの決まりに従って置きます。

## 層

![コードの層と頼ってよい向き。ドメインはどの層にも頼らない](images/architecture/layers.png)

| 層 | 置き場所 | 責務 | import してよい層 |
|---|---|---|---|
| ドメイン | `src/domain/` | 将棋のルール、対局・時計・記録・設定のモデル、Repository のインターフェース | なし |
| アプリケーション | `src/application/` | ユースケース、対局の操作の状態、外部機能のインターフェース（ポート） | ドメイン |
| インフラ | `src/infrastructure/` | localStorage、Web Audio、ファイル保存、クリップボード | ドメイン、アプリケーション |
| 表示 | `src/components/`・`src/hooks/`・`src/presentation/`・`src/App.tsx` | 画面、文言、書式 | ドメイン、アプリケーション |
| ガイド | `src/guide/` | 遊び方ガイドの内容と撮影用シナリオ | ドメイン、アプリケーション、表示の共通部品 |
| 組み立て | `src/main.tsx`・`src/composition/` | 実装の選択と受け渡し | すべて |

- 同じ層の中では import してよい。
- `App.tsx` は、画面の一部としてガイドのダイアログを描画してよい。`components/` は `guide/` を import しない。
- テスト（`*.test.ts(x)`）と `src/test/` は、確かめるために必要なものを import してよい。

## ドメインの区分

![ドメインの区分どうしで、どれがどれを使ってよいかの表](images/architecture/domains.png)

| 区分 | 内容 |
|---|---|
| `shogi` | 盤・駒・マス・利き・成り・合法手・千日手・棋譜の表記 |
| `game` | 対局の集約（局面・棋譜・勝敗）と、指す・待った・投了・時間切れ |
| `clock` | 消費時間・持ち時間・秒読み |
| `record` | 終局した対局の記録と統計、達成と次の相手のすすめ、ストーリーの進み（だれに勝ち、だれと対局できるか）、その Repository |
| `settings` | 対局の設定（対局者名・持ち時間・相手の CPU・駒落ち・観戦）、その Repository |
| `tsume` | 詰将棋の問題と、答えの判定、最短の時間とその Repository |
| `cpu` | CPU の思考（手を並べる・局面に点を付ける・手を選ぶ・投了を決める）と、形勢の計算。仕組みは `docs/cpu-player.md` |

区分ごとにフォルダ（`src/domain/<区分>/`）を作り、型は各フォルダの `types.ts` に置きます。`src/domain/` の直下にはファイルを置きません。フォルダの `index.ts` は、循環した import が見えにくくなるので作りません。

区分どうしの依存の向きは次のとおりです。リントで検査します。

| 区分 | import してよい区分 |
|---|---|
| `shogi` | なし |
| `game` | `shogi` |
| `clock` | `shogi`・`game` |
| `settings` | `shogi`・`clock`・`cpu` |
| `record` | `tsume` 以外のすべて |
| `tsume` | `shogi`・`game` |
| `cpu` | `shogi` |

## 書き方

- クラスは必須にしない。純粋関数とイミュータブルな値で書く。引数を書き換えず、新しい値を返す。
- ドメインの型は、項目に `readonly`、配列に `readonly T[]` を付ける。書き換えてよいのは、新しい局面を作る途中の `cloneBoard` の結果だけ。`Object.freeze` は使わない。
- ドメインは、現在時刻と乱数を自分で読まない。必要なら引数で受け取る。
- 保存・時刻・音などの外部の機能は、使う側の層にインターフェースを置き、インフラに実装を置く。Repository のインターフェースはドメイン、それ以外のポートは `src/application/ports/` に置く。
- 棋譜の表記・駒の名前・「先手／後手」・マスの名前は、ドメインに置く。将棋の用語そのもので、棋譜の表記は「右・左・直・打」のように局面と合法手から決まるため。
- 画面のための文章・時間と日付の書式・ページ送りは、`src/presentation/` に置く。言い回しを直してもドメインに影響しないようにするため。

## 新しいコードを置く場所の決め方

![5つの質問に上から順に答え、最初に「はい」になった層に置く](images/architecture/where-to-put.png)

上から順に当てはめ、最初に「はい」になった所に置きます。

1. ブラウザの API（localStorage・Web Audio・クリップボードなど）を呼ぶか → インフラ
2. React・画面の文言・書式・見た目に関わるか → 表示（遊び方ガイドだけのものはガイド）
3. 画面も保存先もない、紙の上の対局でも成り立つ決まりか → ドメイン
4. ドメインの操作や外部の機能を順に呼ぶ「流れ」か、操作の途中の状態か → アプリケーション
5. どの実装を使うかを選んで渡すだけか → 組み立て

## 依存の向きの検査

CI の `test` ジョブが、型チェックとリントで次を検査します。

- **ESLint**（`frontend/eslint.config.js`）: 層とドメインの区分ごとに、import してはいけない置き場所を `no-restricted-imports` で決める。ドメインでは、引数なしの `new Date()`・`Date.now()`・`Math.random()` も禁止する。
- **TypeScript**（`frontend/tsconfig.domain.json`）: ドメインの本体を、DOM の型なしで検査する。`window` や `localStorage` を書くと型エラーになる。

例外が必要なときは、その 1 行だけを `eslint-disable-next-line` にし、理由と Issue 番号を必ず書きます。テストは検査の対象外です。

## 用語集

1 つの概念には 1 つの名前を使います。

| 用語 | コード上の名前 | 意味 |
|---|---|---|
| 先手・後手 | `Player`（`sente`・`gote`） | 指す側。先手が先に指す |
| 駒 | `Piece` | 種類・持ち主・成っているか |
| マス | `Square` | 盤の 1 マス。`row`・`col` は 0 から数える |
| 局面 | `Position` | 盤・持ち駒・手番 |
| 利きの数 | `AttackCount` | 1 マスに利いている駒の数を、先手と後手で分けたもの。味方の駒があるマス（ひも付き）も数える（`countAttacks`） |
| 指し手 | `Move` | 指した 1 手。盤の駒を動かす手（`BoardMove`）か、駒打ち（`DropMove`） |
| 棋譜 | `KifuEntry` の列 | 指した順の指し手と、その表記 |
| 指し手の文字列 | `moveCode` | 保存と再生に使う短い表記（例: `7776`、`bishop*55`） |
| 対局 | `Game` | 局面・棋譜・勝敗を持つ、対局の集約（`domain/game/game.ts`） |
| 指す手の指定 | `MoveCommand` | これから指す手。合法かどうかは `playMove` が確かめる |
| 対局の操作の状態 | `GameSession` | 対局と、駒の選択・成りの選択待ち・通知（`application/gameSession.ts`） |
| 終局の結果 | `GameResult` | 終局理由と勝者。終局した対局だけが持つ |
| 対局の状態 | `GameStatus` | 対局前（`idle`）・対局中（`playing`）・終局（`finished`） |
| 待った | `undoMove` | 直前の 1 手を取り消す |
| 終局理由 | `EndReason` | 詰み・指せる手がない・投了・千日手・連続王手の千日手・時間切れ。オンラインの対局だけに、通信切れ（`abandoned`）と手数の上限（`moveLimit`）、運営による終了（`stopped`。勝敗なし）がある |
| 千日手 | `repetition` | 同一局面が 4 回現れて引き分け |
| 強制成り | `forcedPromotion` | 行き所のない駒になるため、自動で成ること |
| 対局の記録 | `GameRecord` | 終局した対局の結果。対局履歴の 1 件 |
| 達成 | `AchievementProgress` | 目標の達成と、戦法ごとの途中経過。保存先は `AchievementRepository`。対局履歴を消しても残る |
| 対局の設定 | `GameSettings` | 対局者名・持ち時間・相手・手合割・観戦の選び方。CPU との対局のしかた（`CpuMode`。ストーリーか対 CPU 戦）と、両方の分の相手（`CpuSelection` と `practice`）を持つ |
| 遊び方 | `PlayMode` | ストーリー・対 CPU 戦・対人戦・観戦。設定から読み取り、設定に書き戻す（`domain/settings/playMode.ts`）。詰将棋は対局ではないので含まない |
| 持ち時間・秒読み | `TimeControl` | `mainSeconds` が持ち時間、`byoyomiSeconds` が秒読み |
| 対局履歴の保存先 | `GameRecordRepository` | 記録の読み込み・追加・置き換え・削除。上限は 100 件（`MAX_RECORDS`） |
| 設定の保存先 | `GameSettingsRepository` | 対局の設定の読み込みと保存 |
| 詰将棋の最短の時間の保存先 | `TsumeBestTimeRepository` | 問題ごとの最短の時間（`TsumeBestTimes`、ミリ秒）の読み込みと保存 |
| 詰将棋の問題 | `TsumeProblem` | 攻方（先手）と玉方（後手）の駒、攻方の持ち駒、正解の手。作り方は `docs/tsume-composition.md` |
| 答えの判定 | `TsumeJudgement` | 正解・不正解と、答えとして数えない手（指せない・成るかどうかが未定） |
| 使われ方の記録先 | `UsageReporter` | 遊び方の選択や対局の始まりなどを送る先（`application/ports/usage.ts`）。送れる出来事は型で限る。実装は Google Analytics |
| 対局の部屋 | `OnlineRooms` | オンラインの対局を置くサーバーの窓口（`application/ports/onlineRooms.ts`）。サーバーのない版では `null` |
| 自分の側 | `OnlineSeat` | オンラインの対局で自分が指す側と、サーバーの時計 |
| 勝ちの確かめ | `StoryReferee` | ストーリーの対局の券をもらい、勝ちを送るサーバーの窓口（`application/ports/storyReferee.ts`）。サーバーのない版では `null` |
| 券 | `StoryTicket` | まだ勝っていない相手と対局するために、サーバーが渡すもの。SEED と戦法が入る |
| 証明 | `StoryProof` | サーバーが確かめた勝ち進み。署名が付き、ブラウザに置く |
| 招待を渡す窓口 | `InvitationSender` | 招待の QR コードの画像を作り、保存・コピー・共有する（`application/ports/invitationSender.ts`）。文と共有先のリンクは `presentation/invitation.ts` |
| お知らせ | `Notice` | 運営からのお知らせ。窓口は `NoticeBoard`（`application/ports/noticeBoard.ts`）。サーバーのない版では `null` |
| 通知 | `InboxItem` | 更新・解放の知らせ（`presentation/inboxText.ts`）。届いた時刻と既読は `InboxMemory` で、保存先は `InboxRepository`（`application/ports/inbox.ts`）。画面では、お知らせ（`Notice`）と同じ一覧に並べる |
| 解放 | `Unlock` | ストーリーを進めて挑めるようになったもの。縛り・達人・この先の相手（`domain/record/unlocks.ts`）。次の相手が開くことは含めない |
| いま出す人物 | `Cast` | 運営が一時的に外したもの（`Hidden`）を除いた、ストーリーと人物の一覧（`domain/cpu/cast.ts`） |
| 通信の状態 | `LinkState` | 自分の端末がサーバーにつながっているか（接続中・不安定・通信切れ） |
| CPU | `cpu` | コンピューターの指し手。画面でも「CPU」と呼ぶ（「AI」とは書かない） |
| 局面の点 | `evaluate` | CPU が局面の良し悪しを表す数。歩 1 枚の得を 100 とする |
| 時計 | `GameClock` | 使った時間の積算と時間切れの判定（`domain/clock/gameClock.ts`）。表示と記録には、秒にした `ClockState` を使う |
| 相手の CPU | `CpuOpponent` | CPU が指す側・レベル・戦法・人物（`domain/cpu/opponent.ts`）。人どうしの対局では `null` |
| ストーリー | `Story` | 全員がまとめて入れ替わる、CPU の人物の組（`domain/cpu/story.ts`）。人物は `domain/cpu/stories/<ストーリー>.ts`、名前・口上・絵の背景の色は `presentation/stories/<ストーリー>.ts`、絵は `assets/characters/<ストーリー>/` |
| CPU の人物 | `CpuCharacter` | 本来のレベルと、得意の戦法か好きな手（`CpuTaste`）を持つ相手（`domain/cpu/character.ts`）。ストーリーの id と人物の id で区別する。思考には、人物ではなくレベルとクセだけを渡す |
| CPU の思考 | `CpuPlayer` | 局面を渡すと指し手が返る外部の機能。実装は Web Worker（`infrastructure/cpu/`） |
| 振り駒 | `random`（`SideChoice`） | 人の手番を 2 分の 1 で決めること |
| 外部の機能 | `AppServices` | 保存・音・時刻・ファイル・クリップボード・CPU の思考・乱数の一式。実装は `src/composition/` で選ぶ |

## 既知の逸脱

いまはありません。見つけたら、Issue を作ってここに書きます（Issue 番号・逸脱の内容）。直したら行を消します。

2026-12-22 の点検で見つけた 19 件（[#114](https://github.com/takashi-otomo/simple_shogi/issues/114)〜[#132](https://github.com/takashi-otomo/simple_shogi/issues/132)）は、すべて直しました。
