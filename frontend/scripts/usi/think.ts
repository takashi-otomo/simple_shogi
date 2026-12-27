/** 1 手を考える。段階・時間の使い方・投了の決まりは、アプリの CPU と同じ */
import { answerCpuRequest, cpuRequestOf } from '../../src/application/cpuThinking'
import { cpuTurnTime } from '../../src/application/cpuTurnTime'
import type { CpuChoice } from '../../src/application/ports/cpuPlayer'
import type { ThinkRequest } from './session'

/** @param isStopped 画面から stop が来たか。来たら、その時の手で終える */
export function chooseReply(
  { game, level, limit }: ThinkRequest,
  random: () => number,
  isStopped?: () => boolean
): CpuChoice | null {
  const request = cpuRequestOf(game, { level, style: null }, cpuTurnTime(level, limit))
  return answerCpuRequest(request, random, isStopped)
}
