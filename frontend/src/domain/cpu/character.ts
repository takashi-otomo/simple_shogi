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
  | 'sylvie'
  | 'mimi'
  | 'boan'
  | 'kaname'
  | 'daigo'
  | 'miharu'
  | 'nadide'
  | 'mujina'
  | 'chiyo'

export interface CpuProfile {
  /** 本来の段階。選んだときの初めの値で、後から変えられる */
  readonly level: CpuLevel
  /** 得意の戦法。なければ null */
  readonly style: CpuStyle | null
  /** 好きな手のクセ。得意の戦法がない人物が持つ */
  readonly taste?: CpuTaste
  /** 対局のたびに、使える戦法から 1 つを選ぶか */
  readonly anyStyle?: true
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
  sylvie: { level: 5, style: 'gangi' },
  mimi: { level: 5, style: 'sangenbisha' },
  boan: { level: 6, style: 'hayakurigin' },
  kaname: { level: 6, style: 'mukaibisha' },
  yagura: { level: 7, style: 'yagura' },
  daigo: { level: 7, style: 'gokigen-nakabisha' },
  miharu: { level: 8, style: 'migishikenbisha' },
  nadide: { level: 8, style: 'kakukoukan-shikenbisha' },
  kumakichi: { level: 9, style: 'ibisha-anaguma' },
  mujina: { level: 9, style: 'shikenbisha-anaguma' },
  chiyo: { level: 10, style: null, anyStyle: true }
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
  'sylvie',
  'mimi',
  'boan',
  'kaname',
  'yagura',
  'daigo',
  'miharu',
  'nadide',
  'kumakichi',
  'mujina',
  'chiyo'
]

/** その人物が、これからの対局で指す戦法。なければ null。何でも指す人物は、使える戦法から選ぶ */
export function decideStyle(
  id: CpuCharacterId,
  styles: readonly CpuStyle[],
  random: () => number
): CpuStyle | null {
  const { style, anyStyle } = CPU_PROFILES[id]
  if (!anyStyle) return style
  return styles[Math.floor(random() * styles.length)] ?? null
}

/** 人物を選べるようになる前の設定を読み替えるための、戦法の人物 */
const STYLE_CHARACTERS: Readonly<Record<CpuStyle, CpuCharacterId>> = {
  bougin: 'ginta',
  shikenbisha: 'furiko',
  yagura: 'yagura',
  'ibisha-anaguma': 'kumakichi',
  gangi: 'sylvie',
  sangenbisha: 'mimi',
  hayakurigin: 'boan',
  mukaibisha: 'kaname',
  'gokigen-nakabisha': 'daigo',
  migishikenbisha: 'miharu',
  'kakukoukan-shikenbisha': 'nadide',
  'shikenbisha-anaguma': 'mujina'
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
