/** CPU の戦法のクセ。序盤に、決まった駒組みの手順をたどる。説明は docs/cpu-player.md */
import { cloneBoard, createInitialPosition, pieceAt } from '../shogi/board'
import { handicapPosition, type Handicap } from '../shogi/handicap'
import { parseMoveCode } from '../shogi/moveCode'
import type { MoveCommand } from '../shogi/moveCommand'
import { parseSquare, sameSquare } from '../shogi/square'
import type { KifuEntry, PieceType, Player, Position, Square } from '../shogi/types'
import { listLegalMoves } from './legalMoves'

export type CpuStyle =
  | 'bougin'
  | 'yagura'
  | 'shikenbisha'
  | 'ibisha-anaguma'
  | 'gangi'
  | 'sangenbisha'
  | 'hayakurigin'
  | 'mukaibisha'
  | 'gokigen-nakabisha'
  | 'migishikenbisha'
  | 'kakukoukan-shikenbisha'
  | 'shikenbisha-anaguma'

export const CPU_STYLES: readonly CpuStyle[] = [
  'bougin',
  'yagura',
  'shikenbisha',
  'ibisha-anaguma',
  'gangi',
  'sangenbisha',
  'hayakurigin',
  'mukaibisha',
  'gokigen-nakabisha',
  'migishikenbisha',
  'kakukoukan-shikenbisha',
  'shikenbisha-anaguma'
]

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
  'ibisha-anaguma': [
    '7776',
    '8877',
    '9998',
    '5968',
    '6878',
    '7888',
    '8899',
    '7988',
    '6978',
    '4958'
  ],
  gangi: ['7776', '6766', '7968', '6867', '6978', '4746', '3948', '4847', '5968'],
  sangenbisha: [
    '7776',
    '7675',
    '6766',
    '2878',
    '7968',
    '6867',
    '7876',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958'
  ],
  hayakurigin: ['7776', '6978', '3736', '3938', '3837', '3746', '3635', '4635'],
  mukaibisha: [
    '7776',
    '6766',
    '8877',
    '2888',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958',
    '7978',
    '8786',
    '8886'
  ],
  'gokigen-nakabisha': [
    '7776',
    '5756',
    '5655',
    '2858',
    '5948',
    '4838',
    '3828',
    '3938',
    '4746',
    '3736',
    '7968'
  ],
  migishikenbisha: ['7776', '2848', '4746', '3938', '3847', '4645', '4746', '3736', '2937'],
  'kakukoukan-shikenbisha': [
    '7776',
    '8822+',
    '2868',
    '6978',
    '5948',
    '4838',
    '3828',
    '3938',
    '5756',
    '4746'
  ],
  'shikenbisha-anaguma': [
    '7776',
    '6766',
    '2868',
    '1918',
    '5948',
    '4838',
    '3828',
    '2819',
    '3928',
    '4938',
    '6958',
    '5848'
  ]
}

/**
 * 手順どおりに進めないときの、もう 1 つの形。手順の後に試す。
 * 右四間飛車: ４五歩を突けなければ、銀を５六へ出る（腰掛け銀の形）
 */
const ALTERNATIVES: Readonly<Partial<Record<CpuStyle, readonly PlannedMove[]>>> = {
  migishikenbisha: [{ type: 'silver', from: parseSquare('47'), to: parseSquare('56') }]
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

const planOf = (style: CpuStyle): readonly PlannedMove[] => [
  ...buildPlan(STYLE_MOVES[style]),
  ...(ALTERNATIVES[style] ?? [])
]

const PLANS = Object.fromEntries(CPU_STYLES.map((style) => [style, planOf(style)])) as Record<
  CpuStyle,
  readonly PlannedMove[]
>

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

/** 自由対戦で戦法を選べる、いちばん低いレベル。これより下は、駒組みの戦法を使わない */
export const STYLE_MIN_LEVEL = 4

/** 自由対戦で、CPU に選べる戦法 */
export const styleChoices = (
  level: number,
  handicap: Handicap | null,
  player: Player
): readonly CpuStyle[] => (level < STYLE_MIN_LEVEL ? [] : availableStyles(handicap, player))

/**
 * 手順のうち、まだ指していなくて、いま指せる手。手順の順に並べる。
 * 前の手が損で指せないときに、次の手へ進めるよう、すべて返す
 */
export function plannedMoves(
  position: Position,
  kifu: readonly KifuEntry[],
  style: CpuStyle
): readonly MoveCommand[] {
  if (kifu.length >= OPENING_PLIES) return []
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
  return rest.flatMap(({ type, from, to }) => {
    const piece = board[from.row][from.col]
    if (piece?.type !== type || piece.promoted) return []
    const command = legal.find(
      (move) => move.kind === 'move' && sameSquare(move.from, from) && sameSquare(move.to, to)
    )
    return command ? [command] : []
  })
}
