/** CPU の人物が持つ、本来の段階と得意の戦法。名前と口上は src/presentation/cpuCharacters.ts */
import { handicapPosition, type Handicap } from '../shogi/handicap'
import type { PieceType, Player } from '../shogi/types'
import type { CpuLevel } from './levels'
import { availableStyles, type CpuStyle } from './style'
import { TASTE_PIECE, type CpuTaste } from './taste'

export type CpuCharacterId =
  | 'fuuta'
  | 'nodoka'
  | 'kakurou'
  | 'kurumi'
  | 'nao'
  | 'iara'
  | 'ginta'
  | 'furiko'
  | 'yagura'
  | 'kumakichi'

export interface CpuProfile {
  /** 本来の段階。選んだときの初めの値で、後から変えられる */
  readonly level: CpuLevel
  /** 得意の戦法。なければ null */
  readonly style: CpuStyle | null
  /** 好きな手のクセ。得意の戦法がない人物が持つ */
  readonly taste?: CpuTaste
}

export const CPU_PROFILES: Readonly<Record<CpuCharacterId, CpuProfile>> = {
  fuuta: { level: 1, style: null, taste: 'pawn' },
  nodoka: { level: 1, style: null, taste: 'capture' },
  kakurou: { level: 2, style: null, taste: 'bishop' },
  kurumi: { level: 2, style: null, taste: 'drop' },
  nao: { level: 3, style: null, taste: 'rook' },
  iara: { level: 3, style: null, taste: 'knight' },
  ginta: { level: 4, style: 'bougin' },
  furiko: { level: 4, style: 'shikenbisha' },
  yagura: { level: 7, style: 'yagura' },
  kumakichi: { level: 9, style: 'ibisha-anaguma' }
}

/** 本来の段階の低い順 */
export const CPU_CHARACTER_IDS: readonly CpuCharacterId[] = [
  'fuuta',
  'nodoka',
  'kakurou',
  'kurumi',
  'nao',
  'iara',
  'ginta',
  'furiko',
  'yagura',
  'kumakichi'
]

/** 人物を選べるようになる前の設定を読み替えるための、戦法の人物 */
const STYLE_CHARACTERS: Readonly<Record<CpuStyle, CpuCharacterId>> = {
  bougin: 'ginta',
  shikenbisha: 'furiko',
  yagura: 'yagura',
  'ibisha-anaguma': 'kumakichi'
}

export const characterOfStyle = (style: CpuStyle): CpuCharacterId => STYLE_CHARACTERS[style]

/** player の側で選べる人物。駒落ちで、得意の戦法を指せない人物と、好きな駒がない人物は除く */
export function availableCharacters(
  handicap: Handicap | null,
  player: Player
): readonly CpuCharacterId[] {
  const styles = availableStyles(handicap, player)
  const { board } = handicapPosition(handicap)
  const hasPiece = (type: PieceType) =>
    board.some((row) => row.some((cell) => cell?.owner === player && cell.type === type))
  return CPU_CHARACTER_IDS.filter((id) => {
    const { style, taste } = CPU_PROFILES[id]
    if (style) return styles.includes(style)
    const piece = taste && TASTE_PIECE[taste]
    return !piece || hasPiece(piece)
  })
}
