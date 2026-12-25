import { encodeMove } from '../shogi/moveCode'
import type { Game } from '../game/game'
import { REFUTATIONS } from './refutations'
import type { TsumeProblem } from './types'

/**
 * 正解の手順から外れた王手に対する、玉方の受け（moveCode の形式）。指すと、そのあと何手かけても詰まない。
 * game は外れた手を指した直後の局面。受けを用意していない手（王手でない手など）なら null
 */
export function refutationOf({ id }: TsumeProblem, { kifu }: Game): string | null {
  const last = kifu.at(-1)
  if (!last) return null
  const wrong = encodeMove(last.move)
  const replies = REFUTATIONS[id]?.split('/')[(kifu.length - 1) / 2]?.split(' ') ?? []
  const found = replies.find((entry) => entry.split(':')[1].split(',').includes(wrong))
  return found?.split(':')[0] ?? null
}
