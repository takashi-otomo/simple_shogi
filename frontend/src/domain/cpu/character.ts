/** CPU の人物の決まり。だれがいるかはストーリーごとに決める（stories/） */
import { handicapPosition, type Handicap } from '../shogi/handicap'
import type { PieceType, Player } from '../shogi/types'
import type { CpuLevel } from './levels'
import { availableStyles, type CpuStyle } from './style'
import { TASTE_PIECE, type CpuTaste } from './taste'

export type StoryId = 'komorebi'

/** 指し方のクセ。思考には、人物ではなくこれを渡す */
export interface CpuHabit {
  /** 得意の戦法。なければ null */
  readonly style: CpuStyle | null
  /** 好きな手のクセ。得意の戦法がない人物が持つ */
  readonly taste?: CpuTaste
  /** 対局のたびに、使える戦法から 1 つを選ぶか */
  readonly anyStyle?: true
}

export interface CpuCharacter extends CpuHabit {
  readonly story: StoryId
  /** ストーリーの中で重ならない名前。別のストーリーとは重なってよい */
  readonly id: string
  /** 本来のレベル。選んだときの初めの値で、後から変えられる */
  readonly level: CpuLevel
}

/** これからの対局で指す戦法。なければ null。何でも指す人物は、使える戦法から選ぶ */
export function decideStyle(
  { style, anyStyle }: CpuHabit,
  styles: readonly CpuStyle[],
  random: () => number
): CpuStyle | null {
  if (!anyStyle) return style
  return styles[Math.floor(random() * styles.length)] ?? null
}

/** members のうち、player の側で選べる人物。駒落ちで、得意の戦法を指せない人物と、好きな駒がない人物は除く */
export function availableCharacters(
  members: readonly CpuCharacter[],
  handicap: Handicap | null,
  player: Player
): readonly CpuCharacter[] {
  const styles = availableStyles(handicap, player)
  const { board } = handicapPosition(handicap)
  const hasPiece = (type: PieceType) =>
    board.some((row) => row.some((cell) => cell?.owner === player && cell.type === type))
  return members.filter(({ style, taste }) => {
    if (style) return styles.includes(style)
    const piece = taste && TASTE_PIECE[taste]
    return !piece || hasPiece(piece)
  })
}
