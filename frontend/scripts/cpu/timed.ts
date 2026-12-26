/**
 * 本物の時計で CPU どうしを対局させ、時間切れで負けないかと、1 手の時間を調べる。
 * 使い方: npx tsx scripts/cpu/timed.ts <段階> <持ち時間の秒> <秒読みの秒> [chess|stopwatch] [局数] [手数の上限]
 */
import { cpuTurnTime } from '../../src/application/cpuTurnTime'
import { clockLimit, spend, UNSPENT } from '../../src/domain/clock/timeControl'
import type { TimeControl } from '../../src/domain/clock/types'
import { chooseMove } from '../../src/domain/cpu/chooseMove'
import { CPU_LEVELS, longThinkingOf, thinkingOf } from '../../src/domain/cpu/levels'
import { createGame, playMove, startGame, timeout } from '../../src/domain/game/game'

const [levelText, main, byoyomi, counting = 'chess', games = '1', maxPlies = '300'] =
  process.argv.slice(2)
const level = CPU_LEVELS.find((value) => String(value) === levelText)
if (!level) throw new Error('段階は 1〜10 で指定する')
const timeControl: TimeControl = {
  mainSeconds: Number(main),
  byoyomiSeconds: Number(byoyomi),
  ...(counting === 'stopwatch' && { counting })
}

const times: number[] = []
const ends: Record<string, number> = {}
let longest = 0
for (let i = 0; i < Number(games); i += 1) {
  let game = startGame(createGame())
  const spent = { sente: UNSPENT, gote: UNSPENT }
  while (game.status === 'playing' && game.kifu.length < Number(maxPlies)) {
    const side = game.position.turn
    const limitAt = (thinkMs: number) =>
      clockLimit(timeControl, spent[side].chargedMs, thinkMs, spent[side].considerations)
    const { stopAfterMs = Infinity, thinksLonger } = cpuTurnTime(
      level,
      limitAt(0),
      timeControl.counting
    )
    const start = performance.now()
    const isTimeUp = () => performance.now() - start >= stopAfterMs
    const thinking = (thinksLonger ? longThinkingOf : thinkingOf)(level)
    const command = chooseMove(game.position, Math.random, { ...thinking, isTimeUp }, game)
    const thinkMs = performance.now() - start
    times.push(thinkMs)
    if (limitAt(thinkMs).timedOut) {
      game = timeout(game, side)
      break
    }
    spent[side] = spend(timeControl, spent[side], thinkMs)
    const result = command && playMove(game, command)
    if (!result?.ok) throw new Error('指せない手を選んだ')
    game = result.game
  }
  const end = game.status === 'finished' ? game.result.endReason : '手数の上限'
  ends[end] = (ends[end] ?? 0) + 1
  longest = Math.max(longest, game.kifu.length)
}
times.sort((a, b) => a - b)
const at = (share: number) => Math.round(times[Math.floor((times.length - 1) * share)])
console.log(
  JSON.stringify({
    level,
    timeControl,
    ends,
    longest,
    ms: { half: at(0.5), p90: at(0.9), max: at(1) }
  })
)
