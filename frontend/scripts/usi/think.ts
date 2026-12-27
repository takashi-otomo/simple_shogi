/** 1 手を考える。段階・時間の使い方・投了の決まりは、アプリの CPU と同じ */
import { answerCpuRequest, cpuRequestOf } from '../../src/application/cpuThinking'
import { cpuTurnTime } from '../../src/application/cpuTurnTime'
import type { ThinkReply, ThinkRequest } from './session'

/** @param isStopped 画面から stop が来たか。来たら、その時の手で終える */
export function chooseReply(
  { game, level, style, limit }: ThinkRequest,
  random: () => number,
  isStopped?: () => boolean
): ThinkReply {
  const request = cpuRequestOf(game, { level, style }, cpuTurnTime(level, limit))
  const started = performance.now()
  let reading: ThinkReply['reading'] = null
  const choice = answerCpuRequest(request, random, isStopped, (read) => {
    reading = { ...read, ms: Math.round(performance.now() - started) }
  })
  return { choice, reading }
}
