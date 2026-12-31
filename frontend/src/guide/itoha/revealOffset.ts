import { clamp } from './motion'

/**
 * 図と説明を一緒に見せるために、本文を動かす量（+ で下へ）。
 * picture・frame は「上端が隠れない最大の量」、bubble・guide は「下端が隠れない最小の量」。
 * 図の全体が入らなければ、説明している枠から下を見せる。それも入らなければ、吹き出しを優先する
 */
export function revealOffset({
  picture,
  frame,
  bubble,
  guide
}: Record<'picture' | 'frame' | 'bubble' | 'guide', number>): number {
  if (guide <= picture) return clamp(0, guide, picture)
  if (guide <= frame) return clamp(0, guide, frame)
  return Math.max(bubble, frame)
}
