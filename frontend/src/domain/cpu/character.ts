/** CPU の人物の決まり。だれがいるかはストーリーごとに決める（stories/） */
import type { CpuLevel } from './levels'
import type { CpuStyle } from './style'
import type { CpuTaste } from './taste'

export type StoryId = 'komorebi' | 'girls-school' | 'apartment'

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
  /** レベル。ストーリーでは、いつもこのレベルで指す */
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
