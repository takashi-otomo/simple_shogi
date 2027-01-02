# React 版 実装設計

> **過去の記録**（React へ移したときの設計）です。部品や画面の説明は当時のものです。いまは [architecture.md](architecture.md)、[feature-spec.md](feature-spec.md)、[system-overview.md](system-overview.md) を見てください。

- 対象: `frontend/`（Vue 版を廃止し、React 19 + TypeScript で作り直す）
- 画面仕様: `design/shogi.pen`（画面 01〜16）、機能仕様: `docs/feature-spec.md`
- 型の契約: `frontend/src/domain/<区分>/types.ts`（区分は `docs/architecture.md`）。変更するときは、型を使う側と `docs/architecture.md` の用語集も同じ PR で直す
- **層・依存の向き・型の置き場所は [architecture.md](architecture.md) が優先する。** この文書は React 版を作ったときの設計で、2 章の担当と 3 章の関数の署名は当時のもの。いまの署名はコードを参照する

## 1. 技術構成

| 項目 | 採用 |
|---|---|
| ランタイム | Node.js 26.15.0（`node:26.15.0-alpine`） |
| UI | React 19.3.1 / react-dom 19.3.1 |
| ビルド | Vite 8.4.2 + @vitejs/plugin-react 6.3.1 |
| 言語 | TypeScript 6.0.3（typescript-eslint 8.75 の対応範囲が `<6.1.0` のため 7.x は使わない） |
| テスト | Vitest 5.1.2 + jsdom 31 + Testing Library（react 16.3 / user-event 14.6 / jest-dom 8.0） |
| 品質 | ESLint 10.16（flat config）+ typescript-eslint + react-hooks、Prettier 3.10 |
| スタイル | コンポーネントごとの CSS ファイル（`Foo.tsx` と `Foo.css`）。色・角丸・書体は `src/styles/tokens.css` の CSS 変数だけを使う。一覧・ボタン・骨組みなど、部品をまたぐ動きは `src/styles/motion.css` にまとめ、「動きを減らす」設定と「駒の動き なし」をそこで一度に見る |

テストの実行（Docker）:

```sh
docker compose exec frontend npx vitest run src/domain/shogi/movement.test.ts   # 1 ファイル
docker compose exec frontend npm test                                     # 全体
docker compose exec frontend npx tsc -b --noEmit                          # 型チェック
```

テストファイルは実装と同じディレクトリに `*.test.ts(x)` で置く。

## 2. ディレクトリと担当

> この表は、最初に作ったときの担当の記録です。いまの置き場所は [architecture.md](architecture.md) と README の構成図を見てください（ドメインのファイルは 2026-12-22 に区分のフォルダへ移しました。#130）。

| 担当 | ファイル（テスト含む） |
|---|---|
| 設計者（固定） | `src/domain/types.ts`、`src/test/setup.ts`、`src/test/fixtures.ts`、`src/styles/tokens.css`、`src/styles/global.css`、設定ファイル一式 |
| R1 盤と駒の動き | `src/domain/pieces.ts`、`src/domain/board.ts`、`src/domain/movement.ts`、`src/domain/promotion.ts` |
| R2 合法手と詰み | `src/domain/rules.ts` |
| G 対局の進行と棋譜 | `src/domain/kifu.ts`、`src/domain/game.ts` |
| H 時計・履歴・書式 | `src/domain/format.ts`、`src/domain/history.ts`、`src/hooks/useGameClock.ts`、`src/hooks/useGameHistory.ts` |
| UA 盤まわりの部品 | `src/components/Piece`、`BoardCell`、`Board`、`Komadai`、`PlayerPlate` |
| UB 操作部品・ダイアログ | `src/components/Button`、`TurnIndicator`、`AppHeader`、`Dialog`、`ConfirmDialog`、`GameStartDialog`、`PromotionDialog`、`GameResultDialog`、`NoticeToast` |
| UC 記録パネル | `src/components/RecordPanel`、`MoveList`、`HistoryPanel` |
| AP 画面の組み立て | `src/App.tsx`、`src/App.css`、`src/main.tsx`、`src/App.test.tsx` |
| S 千日手 | `src/domain/repetition.ts`（`positionKey`、`judgeRepetition`）。`game.ts` の指し手の確定で呼ぶ |
| GD 遊び方ガイド | `src/guide/`（`types.ts` は設計者固定。`content.ts` 内容定義、`scenarios.ts` 撮影用の局面、`scenarioFromUrl.ts`、`markdown.ts`、`GuideDialog`）、`AppHeader` の「遊び方」 |
| GC ガイドの撮影 | `scripts/guide/`（`highlight.ts`、`capture.ts`、`generate-markdown.ts`）、`docker-compose.yml` の `guide` サービス、`.github/workflows/update-guide.yml`、`.claude/skills/generate-manual/` |

`src/components/X` は `X.tsx`、`X.css`、`X.test.tsx` の 3 ファイルを指す。
他の担当のファイルは読み取りのみとし、編集しない。

## 3. ドメイン（純粋関数・イミュータブル）

座標は `types.ts` の冒頭コメントのとおり。どの関数も引数を変更せず、新しい値を返す。

### 3.1 `pieces.ts`（R1）

```ts
export const HAND_ORDER: HandPieceType[]            // ['rook','bishop','gold','silver','knight','lance','pawn']
export function pieceChar(piece: Piece): string     // 盤上の 1 文字: 王 飛/龍 角/馬 金 銀/全 桂/圭 香/杏 歩/と（王は先手・後手とも '王'）
export function handPieceChar(type: HandPieceType): string // 飛 角 金 銀 桂 香 歩
export function kifuPieceName(piece: Piece): string // 棋譜用: 王 飛 龍 角 馬 金 銀 成銀 桂 成桂 香 成香 歩 と
export function promotedName(type: 'rook'|'bishop'|'silver'|'knight'|'lance'|'pawn'): string // 龍 馬 成銀 成桂 成香 と
export function playerName(player: Player): string  // 先手 / 後手
export function playerMark(player: Player): string  // ▲ / △
export function opponent(player: Player): Player
export function canPieceTypePromote(type: PieceType): boolean // king・gold は false
export function pieceLabel(piece: Piece): string    // アクセシブル名: 「先手の歩」「後手の馬」
```

### 3.2 `board.ts`（R1）

```ts
export function createInitialBoard(): Board           // 平手
export function emptyHand(): Hand                    // 全種 0
export function createInitialPosition(): Position    // 初期盤・持ち駒なし・先手番
export function cloneBoard(board: Board): Board
export function isInside(sq: Square): boolean
export function sameSquare(a: Square, b: Square): boolean
export function pieceAt(board: Board, sq: Square): Piece | null
export function squareName(sq: Square): string       // 全角筋 + 漢数字段: {row:5,col:2} → '７六'
```

### 3.3 `movement.ts`（R1）

```ts
/** 駒の利き（自玉の王手放置は考えない）。味方の駒があるマスは含めない、相手の駒のマスは含める。飛び駒は駒に当たって止まる */
export function getPseudoMoveTargets(board: Board, from: Square): Square[]
/** sq が player の駒に利かされているか */
export function isSquareAttackedBy(board: Board, sq: Square, player: Player): boolean
```

駒の動き（先手から見た向き。後手は上下反転）: 王=8方向1マス、金と成駒（と・成香・成桂・成銀）=前・斜め前・横・後ろ、銀=前・斜め前・斜め後ろ、桂=前方2マス先の左右（飛び越える）、香=前方へ何マスでも、歩=前1マス、角=斜め何マスでも、飛=縦横何マスでも、馬=角＋縦横1マス、龍=飛＋斜め1マス。

### 3.4 `promotion.ts`（R1）

```ts
export function isInPromotionZone(player: Player, sq: Square): boolean // 先手 row 0-2 / 後手 row 6-8
/** 移動元か移動先が敵陣で、成れる駒種かつ未成 */
export function canPromote(piece: Piece, from: Square, to: Square): boolean
/** 行き所のない駒: 歩・香は最奥段、桂は奥2段（先手 row 0 / row 0-1、後手 row 8 / row 7-8） */
export function mustPromote(piece: Piece, to: Square): boolean
export function promote(piece: Piece): Piece
export function demote(piece: Piece): Piece   // 持ち駒にするとき
```

### 3.5 `rules.ts`（R2）

```ts
export function findKing(board: Board, player: Player): Square | null
export function isInCheck(board: Board, player: Player): boolean
/** from の駒を動かした結果の局面（promote 指定）。取った駒は成りを戻して手番側の持ち駒へ。手番を交代 */
export function applyBoardMove(position: Position, from: Square, to: Square, promote: boolean): { position: Position; move: BoardMove }
/** 持ち駒を打った結果の局面。手番を交代 */
export function applyDrop(position: Position, pieceType: HandPieceType, to: Square): { position: Position; move: DropMove }
/** 手番側の from の駒の合法な移動先（自玉が王手になる手を除く）。from が手番側の駒でなければ [] */
export function getLegalMoveTargets(position: Position, from: Square): Square[]
/**
 * 手番側が pieceType を打てるマス。持っていなければ []。
 * 空きマス / 二歩でない / 行き所がなくならない / 打った後に自玉が王手でない / 打ち歩詰めでない
 */
export function getLegalDropTargets(position: Position, pieceType: HandPieceType): Square[]
/** 手番側に合法手（移動・駒打ち）が 1 つでもあるか */
export function hasAnyLegalMove(position: Position): boolean
/** 手番側が詰んでいるか（王手されていて合法手がない）。持ち駒による合駒も考慮する */
export function isCheckmate(position: Position): boolean
```

打ち歩詰め: 歩を打って相手玉に王手がかかり、その局面で相手に合法手がない場合、その歩打ちは不可。

### 3.6 `kifu.ts`（G）

```ts
/** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
export function formatMove(move: Move, previous: Move | null, before?: Position): string
export function forcedPromotionMessage(notice: ForcedPromotionNotice): { title: string; body: string }
```

- 先頭は手番の記号（▲ 先手 / △ 後手）。
- 移動先は「全角筋＋漢数字段」。直前の手の移動先と同じなら「同」（例 `△同銀`）。
- 駒名は動かす前の駒の `kifuPieceName`（成銀・成桂・成香・と・龍・馬）。
- この手で成れば「成」、成れたのに成らなければ「不成」、駒打ちは常に「打」を付ける。
- 同じ駒種が複数動ける場合の「右・左・上・引・寄・直」は、2026-12-19 から付ける（ロードマップのフェーズ 1。`kifu.ts` の `disambiguation`）。KIF の書き出しでは付けない（KIF は移動元の `(77)` で区別するため）。
- `forcedPromotionMessage`: `title` は「自動で成りました」。`body` は
  `「{駒}は{段}では動けないため、成りを選ばずに「{成った名前}」になりました（{notation}）。」`。
  段は 歩・香 = 先手「一段目」／後手「九段目」、桂 = 先手「一・二段目」／後手「八・九段目」。
  例: `歩は一段目では動けないため、成りを選ばずに「と」になりました（▲９一歩成）。`

### 3.7 `game.ts`（G）

> 2026-12-22 に、対局の集約（`domain/game/game.ts`）・操作の状態（`application/gameSession.ts`）・手番の表示（`presentation/turnIndicator.ts`）に分けた（#120）。振る舞いは下の表のとおり。

```ts
export function createInitialGameState(): GameState   // status 'idle'、初期局面、選択なし、kifu []
export function gameReducer(state: GameState, action: GameAction): GameState
/** 画面上部の手番表示 */
export function turnIndicator(state: GameState): { state: 'idle' | 'turn' | 'check' | 'finished'; label: string; detail: string | null }
```

`gameReducer` の振る舞い:

| アクション | 条件 | 結果 |
|---|---|---|
| `START` | `idle` のとき | `playing` へ。それ以外は無視 |
| `SELECT_SQUARE` | `playing` 以外、または成り選択待ち | 無視（同じ state を返す） |
| | 選択中で、マスが `legalTargets` に含まれる | 指す（下記） |
| | マスに手番側の駒がある | 選択中の同じマスなら解除。それ以外はそのマスを選び、`legalTargets` を計算 |
| | その他 | 選択を解除 |
| `SELECT_HAND` | `playing` で、その駒を 1 枚以上持つ | 同じ駒を選択中なら解除、それ以外は選択して打てるマスを `legalTargets` に。条件外は無視 |
| `CLEAR_SELECTION` | 成り選択待ちでない | 選択と `legalTargets` を消す |
| `CHOOSE_PROMOTION` | 成り選択待ち | `promote` の指定で指す |
| `RESIGN` | `playing` | `finished`、勝者は手番の相手、`endReason: 'resign'`、選択・成り待ちを消す |
| `RESET` | いつでも | `createInitialGameState()` |
| `DISMISS_NOTICE` | いつでも | `notice: null` |

指すときの手順:

1. 盤上の駒を動かす場合、`mustPromote` なら自動で成り、`notice` に強制成りを入れる（棋譜の `forcedPromotion: true`）。
   `canPromote` だけなら `pendingPromotion` を立てて止まる（選択は残す）。どちらでもなければ成らない。
2. 局面を更新し、棋譜に `formatMove(move, 直前の手, 指す前の局面)` を追加する。
3. 選択・`legalTargets`・`pendingPromotion` を消し、新しい手番側の `inCheck` を計算する。
4. 新しい手番側が詰んでいれば `finished`、勝者は指した側、`endReason: 'checkmate'`。
5. 強制成りでない手を指したときは `notice` を `null` に戻す。

`turnIndicator`:

| 状態 | state | label | detail |
|---|---|---|---|
| idle | `idle` | 対局前です | null |
| playing・王手なし | `turn` | 先手の番です／後手の番です | `{棋譜の手数+1}手目` |
| playing・王手 | `check` | 王手されています | `{手数+1}手目` |
| finished | `finished` | 先手の勝ちで終わりました／後手の勝ちで終わりました | null |

### 3.8 `format.ts`（H）

> 2026-12-22 に `src/presentation/format.ts` へ移した（#125）。

```ts
export function formatClock(seconds: number): string     // 0→'0:00'、272→'4:32'、3600→'1:00:00'
export function formatDuration(seconds: number): string  // 382→'6分22秒'、2385→'39分45秒'、59→'0分59秒'、3725→'1時間2分'
export function formatMinutes(seconds: number): string   // 四捨五入した分: 1080→'18分'、89→'1分'
export function formatRecordDate(iso: string): string    // ローカル時刻で '12月10日 21:48'（時分はゼロ埋め2桁）
```

### 3.9 `history.ts`（H）

> 2026-12-22 に、保存を `src/infrastructure/storage/`（#116）、ページ送りと結果の文言を `src/presentation/`（#125）へ移した。

```ts
export const HISTORY_STORAGE_KEY = 'shogi_game_history_v2'
export const MAX_RECORDS = 100
export const PAGE_SIZE = 10
export function loadHistory(storage?: Storage): GameRecord[]       // 壊れた JSON・配列でない値は []
export function saveRecord(record: GameRecord, storage?: Storage): GameRecord[] // 先頭に追加、101 件目以降を捨てる。保存後の一覧を返す
export function removeRecord(id: string, storage?: Storage): GameRecord[]
export function clearHistory(storage?: Storage): GameRecord[]       // [] を返す
export function calculateStats(records: GameRecord[]): HistoryStats
export function paginate<T>(items: T[], page: number, pageSize?: number): { items: T[]; page: number; totalPages: number } // page は 1 始まり。範囲外は端に丸める。0 件でも totalPages は 1
export function resultLabel(record: GameRecord): string             // '先手の勝ち（詰み）' / '後手の勝ち（投了）'
export function createRecordId(now: Date): string                   // 'game_' + ミリ秒
```

`storage` を省略したら `window.localStorage`。

### 3.10 `useGameClock.ts`（H）

> 2026-12-22 に、積算と時間切れの判定を `domain/clock/gameClock.ts` へ移した（#121）。振る舞いは下のとおり。

```ts
export function useGameClock(status: GameStatus, turn: Player): ClockState
```

- `status` が `playing` になった時点を開始時刻として、1 秒ごとに更新する（`Date.now()` の差分で計算し、`setInterval(…, 1000)`）。
- `turn` が変わったら、それまでの手番の考慮秒を合計に足し、`currentThink` を 0 から数え直す。
- `finished` になったら、最後の手番の考慮秒を合計に足して止める（`currentThink` は 0、`elapsed` は固定）。
- `idle` になったらすべて 0 に戻す。
- 秒はすべて `Math.floor`。

### 3.11 `useGameHistory.ts`（H）

```ts
export function useGameHistory(storage?: Storage): {
  records: GameRecord[]
  add(record: GameRecord): void
  remove(id: string): void
  clear(): void
}
```

初回描画時に `loadHistory`。各操作で保存し、状態を更新する。

## 4. コンポーネント

共通ルール:

- 名前付きエクスポート（`export function Board(...)`）。props の型も `export interface BoardProps` で公開する。
- 文言は下記のとおり（デザインの文言と一致させる）。テストは role・アクセシブル名・文言で要素を探す。
- 色は CSS 変数のみ。

### 4.1 盤まわり（UA）

| コンポーネント | props | 表示・振る舞い |
|---|---|---|
| `Piece` | `piece: Piece`、`size?: 'board' \| 'stand'` | `pieceChar` の文字を表示。`role="img"`、`aria-label={pieceLabel(piece)}`。後手は 180° 回転、成り駒の字は `--piece-promoted`。`data-owner`、`data-promoted` 属性 |
| `BoardCell` | `square`、`piece: Piece \| null`、`highlight: 'none' \| 'hint' \| 'selected' \| 'check'`、`onClick(square)` | `<button>`。アクセシブル名は `squareName`＋（駒があれば）半角スペース＋`pieceLabel`。例「７六 先手の歩」「５五」。`data-state` は `empty` / `piece` / `hint`（駒なし）/ `capture`（hint かつ駒あり）/ `selected` / `check`。hint の空きマスには点を表示 |
| `Board` | `board: Board`、`selected: Square \| null`、`targets: Square[]`、`checkSquare: Square \| null`、`onSquareClick(square)` | `role="grid"`、`aria-label="将棋盤"`。81 個の `BoardCell`。上に筋 9〜1、右に段 一〜九 |
| `Komadai` | `owner: Player`、`hand: Hand`、`selectedType: HandPieceType \| null`、`selectable: boolean`、`onSelect(type)` | `role="region"`、`aria-label="先手の持ち駒"`/`"後手の持ち駒"`。`HAND_ORDER` 順に、7 種類すべての `<button>`（アクセシブル名「角 1枚」、`aria-pressed`）。駒の形で出し、2 枚以上なら重ねて枚数の数字を添える。0 枚の枠と、`selectable` が false のときは disabled。1 枚もなければ「なし」 |
| `PlayerPlate` | `owner`、`active: boolean`、`totalSeconds`、`thinkSeconds` | `▲ 先手` / `△ 後手`、`formatClock(totalSeconds)`。active のときだけ「指す番」と「この手 {formatClock(thinkSeconds)}」。`data-active` 属性 |

### 4.2 操作部品・ダイアログ（UB）

| コンポーネント | props | 表示・振る舞い |
|---|---|---|
| `Button` | `kind?: 'primary' \| 'secondary' \| 'danger' \| 'danger-outline' \| 'quiet' \| 'danger-quiet'`（既定 secondary）、`size?: 'md' \| 'sm'`（既定 md）＋ `<button>` の属性 | `type="button"` 既定。`data-kind`・`data-size` 属性。履歴タブの「統計を隠す」「履歴をすべて削除」は sm |
| `TurnIndicator` | `state: 'idle' \| 'turn' \| 'check' \| 'finished'`、`label`、`detail: string \| null` | `role="status"`。label と（あれば）detail を表示。`data-state` |
| `AppHeader` | `status: GameStatus`、`turn: { state, label, detail }`、`elapsedSeconds`、`onStart`、`onResign`、`onReset`、`canUndo: boolean`、`onUndo` | ブランド「シンプル将棋」、`TurnIndicator`、経過時間 `formatClock`、ボタン: `idle` は「対局を始める」、`finished` は「新しい対局を始める」（primary、playing では出さない）／「待った」（secondary、`canUndo` が false なら disabled）／「投了」（danger-outline、playing 以外は disabled）／「初めからやり直す」（secondary、常に有効）／「遊び方」（quiet） |
| `Dialog` | `open`、`title`、`message?`、`children?`、`actions: ReactNode`、`onClose?()`、`initialFocus?: 'first' \| 'last' \| 'content'`（既定 last。content は中身の先頭） | open のときだけ描画。`role="dialog"`、`aria-modal="true"`、`aria-labelledby` で title。Esc で `onClose`。開いたら actions 内のボタンにフォーカスし、Tab/Shift+Tab はダイアログ内を循環。背景（scrim）クリックでは閉じない |
| `ConfirmDialog` | `open`、`title`、`message`、`confirmLabel`、`cancelLabel?`（既定「キャンセル」）、`danger?`、`onConfirm`、`onCancel` | `Dialog` を使う。確定ボタンは danger なら kind=danger、それ以外は primary。Esc は onCancel |
| `ModePicker` | `ModePicker.tsx` の `ModePickerProps` | タイトル「遊び方を選ぶ」。ストーリー・対 CPU 戦・対人戦・観戦・詰将棋のボタンと「閉じる」。開いたら先頭のストーリーを選んでおく |
| `GameStartDialog` | `GameStartDialog.tsx` の `GameStartDialogProps` | タイトルは遊び方の名前。その遊び方に要る設定だけを出す。ボタン「戻る」「対局を始める」（観戦は「観戦を始める」）。Enter で開始、Esc で「戻る」 |
| `PromotionDialog` | `open`、`piece: Piece`（動かす前）、`to: Square`、`onChoose(promote: boolean)` | タイトル「成りますか？」、本文「{handPieceChar}が敵陣（{squareName}）に入ります。成ると「{promotedName}」になります。」。選択肢「{駒}のまま」と「{promotedName}」を駒の絵と並べる。ボタン「成らない」「成る」。Esc では閉じない |
| `GameResultDialog` | `open`、`winner: Player`、`endReason: EndReason`、`totalMoves`、`elapsedSeconds`、`senteSeconds`、`goteSeconds`、`onViewBoard`、`onNewGame`、`onRematch`（CPU に負けたときだけ） | タイトル「{勝者}の勝ち」。本文: 投了「{敗者}が投了しました。結果を対局履歴に保存しました。」、詰み「{敗者}の王が詰みました。結果を対局履歴に保存しました。」。統計 4 項目「{n}手／手数」「{formatDuration}／対局時間」「{formatClock}／先手の使用時間」「{formatClock}／後手の使用時間」。ボタン「盤面を見る」「新しい対局を始める」と、`onRematch` があれば「もう一度対局する」。Esc は onViewBoard |
| `NoticeToast` | `notice: { title: string; body: string } \| null`、`onDismiss`、`durationMs?`（既定 5000） | notice があれば `role="status"` で title と body を表示し、`durationMs` 後に `onDismiss`。notice が変わったらタイマーを掛け直す |

### 4.3 右パネル（UC）

| コンポーネント | props | 表示・振る舞い |
|---|---|---|
| `RecordPanel` | `title: string`、`meta?: string`、`children: ReactNode` | `<section>` を見出し（`h2`）の名前の region にする。`meta`（「6手」「12局」）は見出しの右。中身が多いときは本体だけスクロールする。タブは使わない |
| `MoveList` | `entries: string[]`（棋譜の表記） | 0 件なら「まだ一手も指していません」と「先手の駒を選ぶと、動かせるマスが表示されます」。それ以外は `<ol aria-label="棋譜">` に「{番号}」と表記。最後の手の `<li>` に `aria-current="true"`。更新時に最後の手が見えるようにスクロール（jsdom では呼べない場合があるので `scrollIntoView?.()`） |
| `HistoryPanel` | `records: GameRecord[]`、`onRequestDelete(record)`、`onRequestClearAll()` | 0 件なら「まだ対局の記録がありません」「対局が終わると、結果と統計がここに表示されます」だけ。1 件以上: 見出し「これまでの{n}局」、切り替えボタン「統計を隠す」/「統計を表示」（初期は表示）、統計 6 項目（「{n}%／先手の勝率」「{n}%／後手の勝率」「{n}局／詰み」「{n}手／平均手数」「{formatMinutes}／平均対局時間」「{n}局／投了」）、1 ページ 10 件の一覧（行: `resultLabel`、`formatRecordDate`、「{n}手」、`formatDuration`、削除ボタン aria-label「{formatRecordDate} の対局を削除」）、「履歴をすべて削除」、ページ送り「前へ」「{page} / {total} ページ」「次へ」（端では disabled。1 ページしかなければページ送り自体を出さない）。records が減ってページが範囲外になったら最終ページに丸める |

### 4.4 画面（AP）

> 2026-12-22 に、対局の進行・記録・時間切れ・音を `hooks/useGameController.ts` と `application/` のユースケースへ移した（#119）。`App` は画面の組み立てだけを行い、`services` を受け取る。

`App` が `useReducer(gameReducer, …, createInitialGameState)`、`useGameClock`、`useGameHistory` をまとめる。

- 起動直後は `GameStartDialog` を開く。「キャンセル」で閉じ、ヘッダーの「対局を始める」で `START`（ダイアログは出さない）。
- 「投了」→ `ConfirmDialog`（タイトル「{手番}が投了しますか？」、本文「投了すると{相手}の勝ちで対局が終わり、結果が対局履歴に保存されます。」、「対局を続ける」「投了する」danger）→ `RESIGN`。
- 「初めからやり直す」→ `ConfirmDialog`（「初めからやり直しますか？」、「いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。」、「キャンセル」「やり直す」danger）→ `RESET` して `GameStartDialog` を開く。
- 「待った」→ 確認なしで `UNDO`（`gameReducer` が直前の 1 手を取り消す。有効かどうかは `canUndo(state)`）。
- `finished` になったら 1 回だけ `GameRecord` を保存し、`GameResultDialog` を開く。「盤面を見る」で閉じる。ダイアログとヘッダーの「新しい対局を始める」は `RESET` して `GameStartDialog` を開く。
- 成り選択待ちなら `PromotionDialog`。`notice` があれば `NoticeToast`（`forcedPromotionMessage`）。
- 配置: 左の列に後手の `PlayerPlate`・駒台・`RecordPanel`「対局履歴」、中央に盤、右の列に `RecordPanel`「棋譜」・先手の駒台・`PlayerPlate`。左右の列は同じ幅（360px）で盤を画面の中央に置き、1100px 未満では 1 列にする。盤のマスは CSS 変数 `--cell-w`／`--cell-h` で画面幅に合わせて縮める。盤の `checkSquare` は手番側が王手されているとき、その王のマス。
  詰みで終局したときは、詰まされた側の王のマスを `checkSquare` にする。
- 駒台は手番側のものだけ選択可能（`playing` のとき）。
- 記録: 「棋譜」の `RecordPanel` に `MoveList`（棋譜の表記）、「対局履歴」の `RecordPanel` に `HistoryPanel`。履歴の削除は `ConfirmDialog`（「この対局を削除しますか？」「{日時} の対局（{resultLabel のかっこ内を含む表記}）を履歴から削除します。統計も計算し直します。元に戻せません。」「キャンセル」「削除する」danger）、すべて削除は（「対局履歴をすべて削除しますか？」「{n}局の記録と統計がすべて消えます。元に戻せません。」「キャンセル」「すべて削除する」danger）。
- キーボード: ダイアログが開いていないとき Esc で `CLEAR_SELECTION`。Ctrl/Cmd+R の独自処理はしない（ブラウザの再読み込みに任せる）。
- `GameRecord` の `startedAt` は `START` した時刻、`endedAt` は終局時刻、時間は `useGameClock` の値。
