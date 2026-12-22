# 設計: 層と依存の向き

`frontend/src` の置き場所と依存の向きの決まりです。ほかの文書と食い違うときは、この文書が優先します。
決めた経緯と作業の一覧は、親 Issue [#113](https://github.com/takashi-otomo/simple_shogi/issues/113) にあります。

いまのコードには、この決まりから外れている所があります。[既知の逸脱](#既知の逸脱) に一覧があります。新しいコードは、はじめからこの決まりに従って置きます。

## 層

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

| 区分 | 内容 |
|---|---|
| `shogi` | 盤・駒・マス・利き・成り・合法手・千日手・棋譜の表記 |
| `game` | 対局の集約（局面・棋譜・勝敗）と、指す・待った・投了・時間切れ |
| `clock` | 消費時間・持ち時間・秒読み |
| `record` | 終局した対局の記録と統計、その Repository |
| `settings` | 対局の設定（対局者名・持ち時間）、その Repository |

いまは多くのファイルが `src/domain/` の直下にあります。まとめて移す作業は [#130](https://github.com/takashi-otomo/simple_shogi/issues/130) です。新しいファイルは、はじめから区分のフォルダに置きます。

## 書き方

- クラスは必須にしない。純粋関数とイミュータブルな値で書く。引数を書き換えず、新しい値を返す。
- ドメインは、現在時刻と乱数を自分で読まない。必要なら引数で受け取る。
- 保存・時刻・音などの外部の機能は、使う側の層にインターフェースを置き、インフラに実装を置く。Repository のインターフェースはドメイン、それ以外のポートは `src/application/ports/` に置く。
- 棋譜の表記・駒の名前・「先手／後手」・マスの名前は、将棋の用語なのでドメインに置く。画面のための文章と書式は表示の層に置く。

## 新しいコードを置く場所の決め方

上から順に当てはめ、最初に「はい」になった所に置きます。

1. ブラウザの API（localStorage・Web Audio・クリップボードなど）を呼ぶか → インフラ
2. React・画面の文言・書式・見た目に関わるか → 表示（遊び方ガイドだけのものはガイド）
3. 画面も保存先もない、紙の上の対局でも成り立つ決まりか → ドメイン
4. ドメインの操作や外部の機能を順に呼ぶ「流れ」か、操作の途中の状態か → アプリケーション
5. どの実装を使うかを選んで渡すだけか → 組み立て

## 依存の向きの検査

CI の `test` ジョブが、型チェックとリントで次を検査します。

- **ESLint**（`frontend/eslint.config.js`）: 層ごとに、import してはいけない置き場所を `no-restricted-imports` で決める。ドメインでは、引数なしの `new Date()`・`Date.now()`・`Math.random()` も禁止する。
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
| 指し手 | `Move` | 指した 1 手。盤の駒を動かす手（`BoardMove`）か、駒打ち（`DropMove`） |
| 棋譜 | `KifuEntry` の列 | 指した順の指し手と、その表記 |
| 指し手の文字列 | `moveCode` | 保存と再生に使う短い表記（例: `7776`、`bishop*55`） |
| 対局 | `GameState` | 局面・棋譜・勝敗を持つ、対局の本体（いまは画面の操作の状態も含む。#120 で分ける） |
| 対局の状態 | `GameStatus` | 対局前（`idle`）・対局中（`playing`）・終局（`finished`） |
| 待った | `UNDO` | 直前の 1 手を取り消す |
| 終局理由 | `EndReason` | 詰み・投了・千日手・連続王手の千日手・時間切れ |
| 千日手 | `repetition` | 同一局面が 4 回現れて引き分け |
| 強制成り | `forcedPromotion` | 行き所のない駒になるため、自動で成ること |
| 対局の記録 | `GameRecord` | 終局した対局の結果。対局履歴の 1 件 |
| 対局の設定 | `GameSettings` | 対局者名と持ち時間 |
| 持ち時間・秒読み | `TimeControl` | `mainSeconds` が持ち時間、`byoyomiSeconds` が秒読み |
| 対局履歴の保存先 | `GameRecordRepository` | 記録の読み込み・追加・削除。上限は 100 件（`MAX_RECORDS`） |
| 設定の保存先 | `GameSettingsRepository` | 対局の設定の読み込みと保存 |
| 時計 | `ClockState` | 使った時間・考えている時間・残り時間 |

## 既知の逸脱

直した Issue から、この表の行を消します。

| Issue | 逸脱 |
|---|---|
| [#119](https://github.com/takashi-otomo/simple_shogi/issues/119) | 対局の流れが `App.tsx` に書かれている |
| [#120](https://github.com/takashi-otomo/simple_shogi/issues/120) | 対局の状態に、画面の操作の状態が混ざっている |
| [#121](https://github.com/takashi-otomo/simple_shogi/issues/121) | 消費時間の積算と時間切れの判定がフックにある |
| [#122](https://github.com/takashi-otomo/simple_shogi/issues/122) | 棋譜の 1 手を作る処理が 2 か所にある |
| [#123](https://github.com/takashi-otomo/simple_shogi/issues/123) | 不正な対局の状態を型で作れる |
| [#124](https://github.com/takashi-otomo/simple_shogi/issues/124) | 対局の記録を作る関数がドメインにない |
| [#125](https://github.com/takashi-otomo/simple_shogi/issues/125) | 画面の文言・書式・ページ送りがドメインにある |
| [#126](https://github.com/takashi-otomo/simple_shogi/issues/126) | KIF の変換が現在時刻を読み、部品がファイルを保存している |
| [#127](https://github.com/takashi-otomo/simple_shogi/issues/127) | `components/` と `guide/` が相互に依存し、`main.tsx` が保存先へ直接書いている |
| [#128](https://github.com/takashi-otomo/simple_shogi/issues/128) | 座標の変換と盤の大きさが、何か所にも直書きされている |
| [#129](https://github.com/takashi-otomo/simple_shogi/issues/129) | ドメインの型が書き換えを許している |
| [#130](https://github.com/takashi-otomo/simple_shogi/issues/130) | 型が `types.ts` に集まり、区分のフォルダに分かれていない |
| [#131](https://github.com/takashi-otomo/simple_shogi/issues/131) | 用語と定数が重複している |
| [#132](https://github.com/takashi-otomo/simple_shogi/issues/132) | ガイドの型・設定値・Markdown の生成が混ざっている |
