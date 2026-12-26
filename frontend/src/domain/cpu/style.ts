/** CPU の戦法のクセ。序盤に、決まった駒組みの手順をたどる。説明は docs/cpu-player.md */
import { cloneBoard, createInitialPosition, pieceAt } from '../shogi/board'
import { handicapPosition, type Handicap } from '../shogi/handicap'
import { parseMoveCode } from '../shogi/moveCode'
import type { MoveCommand } from '../shogi/moveCommand'
import { sameSquare } from '../shogi/square'
import type { KifuEntry, PieceType, Player, Position, Square } from '../shogi/types'
import { listLegalMoves } from './legalMoves'

export type CpuStyle = 'bougin' | 'yagura' | 'shikenbisha' | 'ibisha-anaguma'

export const CPU_STYLES: readonly CpuStyle[] = ['bougin', 'yagura', 'shikenbisha', 'ibisha-anaguma']

/**
 * 先手から見た、自分の駒組みの手順。相手の指し手は含まない。
 * 遊び方ガイドの戦法の指し手（src/guide/tactics/sequences.ts）の、先手の手と同じ
 */
export const STYLE_MOVES: Readonly<Record<CpuStyle, readonly string[]>> = {
  bougin: ['2726', '2625', '3938', '3827', '2726', '6978', '2615'],
  yagura: [
    '7776',
    '6766',
    '7978',
    '7877',
    '8879',
    '5968',
    '6878',
    '7888',
    '6978',
    '4958',
    '5867',
    '3948',
    '5756'
  ],
  shikenbisha: [
    '7776',
    '6766',
    '2868',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958',
    '4746',
    '3736',
    '5756',
    '1716'
  ],
  'ibisha-anaguma': ['7776', '8877', '9998', '5968', '6878', '7888', '8899', '7988', '6978', '4958']
}

/** この手数を過ぎたら、手順は使わない */
const OPENING_PLIES = 50

interface PlannedMove {
  type: PieceType
  from: Square
  to: Square
}

/** 先手の飛車の初めの位置 */
const ROOK_HOME: Square = { row: 7, col: 7 }

const rotate = ({ row, col }: Square): Square => ({ row: 8 - row, col: 8 - col })

/** 手順の各手に、動かす駒の種類を付ける。同じマスの間を別の駒が動く手を見分けるため */
function buildPlan(codes: readonly string[]): readonly PlannedMove[] {
  const board = cloneBoard(createInitialPosition().board)
  return codes.map((code) => {
    const command = parseMoveCode(code)
    const piece = command.kind === 'move' ? board[command.from.row][command.from.col] : null
    if (command.kind !== 'move' || !piece) throw new Error(`手順の手が正しくありません: ${code}`)
    board[command.to.row][command.to.col] = piece
    board[command.from.row][command.from.col] = null
    return { type: piece.type, from: command.from, to: command.to }
  })
}

const PLANS = Object.fromEntries(
  CPU_STYLES.map((style) => [style, buildPlan(STYLE_MOVES[style])])
) as Record<CpuStyle, readonly PlannedMove[]>

const facing = (plan: readonly PlannedMove[], player: Player) =>
  player === 'sente'
    ? plan
    : plan.map((move) => ({ ...move, from: rotate(move.from), to: rotate(move.to) }))

/** player が使える戦法。駒落ちで、飛車か手順で動かす駒を落としている戦法は除く */
export function availableStyles(handicap: Handicap | null, player: Player): readonly CpuStyle[] {
  const before = createInitialPosition().board
  const { board } = handicapPosition(handicap)
  const isMissing = (square: Square) => pieceAt(before, square) && !pieceAt(board, square)
  const rook = player === 'sente' ? ROOK_HOME : rotate(ROOK_HOME)
  if (isMissing(rook)) return []
  return CPU_STYLES.filter(
    (style) => !facing(PLANS[style], player).some(({ from }) => isMissing(from))
  )
}

/** 手順のうち、まだ指していなくて、いま指せる最初の手。なければ null */
export function plannedMove(
  position: Position,
  kifu: readonly KifuEntry[],
  style: CpuStyle
): MoveCommand | null {
  if (kifu.length >= OPENING_PLIES) return null
  const { board, turn } = position
  const played = (planned: PlannedMove) =>
    kifu.some(
      ({ move }) =>
        move.kind === 'move' &&
        move.player === turn &&
        move.piece.type === planned.type &&
        sameSquare(move.from, planned.from) &&
        sameSquare(move.to, planned.to)
    )
  const rest = facing(PLANS[style], turn).filter((planned) => !played(planned))
  const legal = listLegalMoves(position)
  for (const { type, from, to } of rest) {
    const piece = board[from.row][from.col]
    if (piece?.type !== type || piece.promoted) continue
    const command = legal.find(
      (move) => move.kind === 'move' && sameSquare(move.from, from) && sameSquare(move.to, to)
    )
    if (command) return command
  }
  return null
}
