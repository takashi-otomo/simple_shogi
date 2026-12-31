import { clamp } from './motion'

/**
 * 図と説明を一緒に見せるために、本文を動かす量（+ で下へ）。
 * picture・frame は「上端が隠れない最大の量」、bubble・guide は「下端が隠れない最小の量」。
 * 図の全体が入らなければ、説明の下端にそろえ、図をできるだけ広く見せる。枠が切れるなら、枠から下を見せる。それも入らなければ、説明とボタンを優先する
 */
export function revealOffset({
  picture,
  frame,
  bubble,
  guide
}: Record<'picture' | 'frame' | 'bubble' | 'guide', number>): number {
  if (guide <= picture) return clamp(0, guide, picture)
  if (guide <= frame) return guide
  return bubble <= frame ? frame : guide
}
