import type { Helper } from './helpers'
import type { HelperLine } from './types'

export const GREETING = -1

/** どんでん返しで、裏を向くまでと、表に返って止まるまで */
export const TURN_OUT_MS = 240
export const TURN_IN_MS = 620

/** 案内役が、いま話していること。同じことをもう一度話すときも、新しいオブジェクトにする */
export interface HelperTurn {
  /** 図の id。交代の名乗りなら null */
  id: string | null
  /** 図の何番目の番号か。GREETING ならあいさつ */
  at: number
  line: HelperLine
  /** 話し終えたら、次の番号へ進むか */
  continues: boolean
  /** 説明している所が見えるまで、本文を動かすか */
  reveals: boolean
}

export const helperTurn = (
  { talks }: Helper,
  id: string,
  at: number,
  { continues = false, reveals = false }: Partial<Pick<HelperTurn, 'continues' | 'reveals'>> = {}
): HelperTurn => {
  const { greeting, points } = talks[id]
  return { id, at, line: at === GREETING ? greeting : points[at], continues, reveals }
}

export const helloTurn = ({ hello }: Helper): HelperTurn => ({
  id: null,
  at: GREETING,
  line: hello,
  continues: true,
  reveals: false
})
