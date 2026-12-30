import { useEffect, useState } from 'react'
import { awardTsume } from '../application/achievements'
import type { Clock } from '../application/ports/clock'
import type { TsumeTally } from '../application/ports/tsumeTally'
import type { UsageReporter } from '../application/ports/usage'
import {
  countHints,
  createTsumeSession,
  pendingReply,
  tsumeSessionReducer,
  type TsumeSessionAction
} from '../application/tsumeSession'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import type { AchievementId } from '../domain/record/types'
import { addSolvedTime } from '../domain/tsume/bestTimes'
import type { TsumeBestTimeRepository } from '../domain/tsume/tsumeBestTimeRepository'
import type { TsumeProblem } from '../domain/tsume/types'

/** 自分が指してから、相手の手を盤に反映するまでの時間。駒が動く時間（Piece.css の piece-slide）より長くする */
export const REPLY_MS = 800

/** 詰将棋を解く操作に現在時刻を渡し、詰んだら最短の時間を保存する */
export function useTsumeSession(
  firstProblem: TsumeProblem,
  clock: Clock,
  repository: TsumeBestTimeRepository,
  achievements?: AchievementRepository,
  usage?: UsageReporter,
  tally?: TsumeTally | null
) {
  const [session, setSession] = useState(() => createTsumeSession(firstProblem))
  const [bestTimes, setBestTimes] = useState(() => repository.load())
  /** いま解いた時間が、最短の記録になったか */
  const [improved, setImproved] = useState(false)
  /** いま解いて、新しく達成したもの */
  const [earned, setEarned] = useState<readonly AchievementId[]>([])
  const [now, setNow] = useState(0)

  const { startedAt, solvedMs } = session
  const running = startedAt !== null && solvedMs === null

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(clock.now().getTime()), 200)
    return () => clearInterval(timer)
  }, [running, clock])

  const reply = pendingReply(session)
  const replying = reply !== null

  useEffect(() => {
    if (!replying) return
    const timer = setTimeout(() => {
      const at = clock.now().getTime()
      setSession((current) => tsumeSessionReducer(current, { type: 'REPLY' }, at))
    }, REPLY_MS)
    return () => clearTimeout(timer)
  }, [replying, clock])

  const dispatch = (action: TsumeSessionAction) => {
    const at = clock.now().getTime()
    const next = tsumeSessionReducer(session, action, at)
    setNow(at)
    setSession(next)
    const about = { problem: next.problem.id, moves: next.problem.solution.length }
    if (session.startedAt === null && next.startedAt !== null) {
      usage?.report({ name: 'tsume_start', params: about })
      tally?.started(next.problem.id)
    }
    if (session.solvedMs === null && next.solvedMs !== null) {
      const hints = countHints(next)
      const seconds = Math.round(next.solvedMs / 1000)
      usage?.report({ name: 'tsume_solve', params: { ...about, hints, seconds } })
      const result = addSolvedTime(bestTimes, next.problem.id, {
        ms: next.solvedMs,
        hints
      })
      setBestTimes(result.best)
      setImproved(result.improved)
      if (result.improved) repository.save(result.best)
      tally?.solved(next.problem.id, hints, Object.keys(result.best))
      const solvedCount = Object.keys(result.best).length
      setEarned(achievements ? awardTsume(achievements, solvedCount, clock.now()) : [])
    }
  }

  /** 始めてからの時間（ミリ秒）。始める前は 0、詰んだあとは止まった時間 */
  const elapsedMs = solvedMs ?? (startedAt === null ? 0 : Math.max(0, now - startedAt))

  return {
    session,
    reply,
    dispatch,
    bestTimes,
    improved,
    earned: solvedMs === null ? [] : earned,
    elapsedMs
  }
}
