/**
 * 将棋アプリ全体で共有する型定義。
 * このファイルは設計上の契約（docs/react-design.md）であり、各モジュールはこれに従う。
 *
 * 座標系: board[row][col]
 *   row 0 = 一段目（後手の最奥）… row 8 = 九段目（先手の最奥）
 *   col 0 = ９筋（盤の左端）… col 8 = １筋（盤の右端）
 *   例: ７六 = { row: 5, col: 2 }
 */

export type Player = 'sente' | 'gote'

export type PieceType = 'king' | 'rook' | 'bishop' | 'gold' | 'silver' | 'knight' | 'lance' | 'pawn'

/** 持ち駒になりうる駒（王以外） */
export type HandPieceType = Exclude<PieceType, 'king'>

export interface Piece {
  type: PieceType
  owner: Player
  promoted: boolean
}

export type Cell = Piece | null

/** 9×9。board[row][col] */
export type Board = Cell[][]

export interface Square {
  row: number
  col: number
}

/** 駒種ごとの枚数 */
export type Hand = Record<HandPieceType, number>

export type Hands = Record<Player, Hand>

/** 局面: 盤・持ち駒・手番 */
export interface Position {
  board: Board
  hands: Hands
  turn: Player
}

export interface BoardMove {
  kind: 'move'
  player: Player
  from: Square
  to: Square
  /** 動かす前の駒 */
  piece: Piece
  /** この手で成るか */
  promote: boolean
  /** 取った駒（取る前の状態のまま。成り駒なら promoted: true） */
  captured: Piece | null
}

export interface DropMove {
  kind: 'drop'
  player: Player
  to: Square
  pieceType: HandPieceType
}

export type Move = BoardMove | DropMove

/** 棋譜の 1 手 */
export interface KifuEntry {
  move: Move
  /** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
  notation: string
  /** 行き所のない駒のため自動で成った手 */
  forcedPromotion: boolean
  /** この手で相手の王に王手をかけたか（連続王手の千日手の判定に使う） */
  check: boolean
}

export type GameStatus = 'idle' | 'playing' | 'finished'

/**
 * 終局理由
 * - checkmate: 詰み / resign: 投了
 * - repetition: 千日手（同一局面 4 回）で引き分け。winner は null
 * - perpetualCheck: 連続王手の千日手。王手をかけ続けた側の反則負け
 * - timeout: 時間切れ。持ち時間（と秒読み）を使い切った側の負け
 */
export type EndReason = 'checkmate' | 'resign' | 'repetition' | 'perpetualCheck' | 'timeout'

export type Selection =
  { kind: 'square'; square: Square } | { kind: 'hand'; pieceType: HandPieceType } | null

export interface PendingPromotion {
  from: Square
  to: Square
}

/** 強制成りの通知 */
export interface ForcedPromotionNotice {
  kind: 'forcedPromotion'
  owner: Player
  pieceType: 'pawn' | 'lance' | 'knight'
  notation: string
}

export type Notice = ForcedPromotionNotice

export interface GameState {
  status: GameStatus
  position: Position
  selection: Selection
  /** 選択中の駒（または持ち駒）で動ける／打てるマス */
  legalTargets: Square[]
  /** 手番側が王手されているか */
  inCheck: boolean
  pendingPromotion: PendingPromotion | null
  kifu: KifuEntry[]
  /**
   * 千日手の判定用。開始局面と、各手を指した後の局面のキー（positionKey）。
   * 常に kifu.length + 1 件
   */
  positionHistory: string[]
  /** 勝者。引き分け（千日手）と対局中は null */
  winner: Player | null
  endReason: EndReason | null
  notice: Notice | null
}

export type GameAction =
  | { type: 'START' }
  | { type: 'SELECT_SQUARE'; square: Square }
  | { type: 'SELECT_HAND'; pieceType: HandPieceType }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'CHOOSE_PROMOTION'; promote: boolean }
  | { type: 'RESIGN' }
  | { type: 'RESET' }
  /** 待った: 直前の 1 手を取り消す（対局中で 1 手以上指しているときだけ有効） */
  | { type: 'UNDO' }
  /** 時間切れ: loser の負けで終局する（対局中だけ有効） */
  | { type: 'TIMEOUT'; loser: Player }
  | { type: 'DISMISS_NOTICE' }

/** 対局履歴の 1 件（localStorage に保存） */
export interface GameRecord {
  id: string
  /** ISO 8601 */
  startedAt: string
  /** ISO 8601 */
  endedAt: string
  /** 引き分け（endReason が repetition）のときだけ null */
  winner: Player | null
  endReason: EndReason
  totalMoves: number
  elapsedSeconds: number
  senteSeconds: number
  goteSeconds: number
  /**
   * 指し手の列（moveCode.ts の形式。例: '7776'・'8822+'・'2423='・'bishop*95'）。
   * 対局の再生と棋譜の書き出しに使う。棋譜を保存する前の記録には無い
   */
  moves?: string[]
  /** 対局者名（2026-12-19 以降の記録） */
  players?: PlayerNames
  /** 持ち時間の設定（2026-12-19 以降の記録） */
  timeControl?: TimeControl
}

/** 対局者名。空欄なら画面では「先手」「後手」と表示する */
export interface PlayerNames {
  sente: string
  gote: string
}

/**
 * 持ち時間。秒で持つ。mainSeconds と byoyomiSeconds が両方 0 なら時間制限なし（使った時間を記録するだけ）。
 * - mainSeconds > 0, byoyomiSeconds = 0: 切れ負け（持ち時間を使い切ったら負け）
 * - byoyomiSeconds > 0: 持ち時間を使い切ったあとは、1 手ごとに byoyomiSeconds 以内に指す（超えたら負け）
 */
export interface TimeControl {
  mainSeconds: number
  byoyomiSeconds: number
}

/** 対局の設定（開始のダイアログで選び、ブラウザに保存する） */
export interface GameSettings {
  players: PlayerNames
  timeControl: TimeControl
}

/** 持ち時間があるときの、1 人分の残り時間の表示（秒、切り上げ） */
export interface PlayerClockLimit {
  /** 持ち時間の残り。使い切ったら 0 */
  mainLeft: number
  /** 秒読みの残り。秒読みが無い設定なら null。持ち時間が残っている間は byoyomiSeconds（満タン） */
  byoyomiLeft: number | null
  /** 持ち時間を使い切って秒読みに入っているか */
  inByoyomi: boolean
}

export interface HistoryStats {
  total: number
  senteWins: number
  goteWins: number
  /** 0〜100 の整数（四捨五入）。対局 0 件なら 0 */
  senteWinRate: number
  goteWinRate: number
  /** 引き分け（千日手）の局数 */
  draws: number
  checkmates: number
  resigns: number
  /** 連続王手の千日手で終わった局数 */
  perpetualChecks: number
  /** 時間切れで終わった局数 */
  timeouts: number
  /** 四捨五入した整数。0 件なら 0 */
  averageMoves: number
  /** 四捨五入した整数（秒）。0 件なら 0 */
  averageSeconds: number
}

export interface ClockState {
  /** 対局開始からの経過秒 */
  elapsed: number
  /** 完了した手番の消費秒の合計（現在の手番の考慮時間は含まない。終局時に加算される） */
  sente: number
  gote: number
  /** 現在の手番の考慮秒（対局中のみ。終局後と対局前は 0） */
  currentThink: number
  /** 持ち時間があるときの残り。時間制限なしなら null */
  limits: Record<Player, PlayerClockLimit> | null
  /** 持ち時間（と秒読み）を使い切った側。対局中に一度だけ立つ。なければ null */
  timedOut: Player | null
}
