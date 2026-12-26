import type { Evaluation, TurningPoint } from '../domain/cpu/analysis'
import { playerMark } from '../domain/shogi/pieces'

/** これより差が小さければ「互角」とする（歩 2 枚分） */
const EVEN = 200
/** これ以上の差は「大きく有利」とする（銀と桂の間 2 枚分） */
const LARGE = 1000

/** 形勢を短い言葉にする。例: 互角・▲ 有利・△ 大きく有利・▲ の詰み */
export function situationText({ score, mate }: Evaluation): string {
  if (mate) return `${playerMark(mate)} の詰み`
  if (Math.abs(score) < EVEN) return '互角'
  const mark = playerMark(score > 0 ? 'sente' : 'gote')
  return `${mark} ${Math.abs(score) >= LARGE ? '大きく有利' : '有利'}`
}

/** いちばん大きく動いた手の説明。例: 24手目で形勢が大きく動きました */
export function keyMoveText(point: TurningPoint | null): string {
  if (!point) return '大きく動いた手はありません'
  return point.kind === 'missedMate'
    ? `${point.ply}手目に詰みがありました`
    : `${point.ply}手目で形勢が大きく動きました`
}
