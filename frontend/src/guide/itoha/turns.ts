import { ITOHA_TALKS, type ItohaLine } from './talks'

export const GREETING = -1

/** イトハが、いま話していること。同じことをもう一度話すときも、新しいオブジェクトにする */
export interface ItohaTurn {
  /** 図の id */
  id: string
  /** 図の何番目の番号か。GREETING ならあいさつ */
  at: number
  line: ItohaLine
  /** 話し終えたら、次の番号へ進むか */
  continues: boolean
  /** 説明している所が見えるまで、本文を動かすか */
  reveals: boolean
}

export const itohaTurn = (
  id: string,
  at: number,
  { continues = false, reveals = false }: Partial<Pick<ItohaTurn, 'continues' | 'reveals'>> = {}
): ItohaTurn => {
  const { greeting, points } = ITOHA_TALKS[id]
  return { id, at, line: at === GREETING ? greeting : points[at], continues, reveals }
}
