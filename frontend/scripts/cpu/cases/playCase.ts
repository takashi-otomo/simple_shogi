/**
 * 1 つのケースの前提のとおりに対局させ、1 局ごとの結果を標準出力に JSON で出す。run.ts から使う。
 * 使い方: npx tsx scripts/cpu/cases/playCase.ts <前提の JSON> <組の数> <乱数の種>
 */
import { cpuTurnTime } from '../../../src/application/cpuTurnTime'
import type { TimeControl } from '../../../src/domain/clock/types'
import { clockLimit, spend, UNSPENT, type Spent } from '../../../src/domain/clock/timeControl'
import { chooseMove, type Thinking } from '../../../src/domain/cpu/chooseMove'
import { longThinkingOf, thinkingOf } from '../../../src/domain/cpu/levels'
import { createGame, playMove, startGame, timeout, type Game } from '../../../src/domain/game/game'
import type { Player } from '../../../src/domain/shogi/types'
import { installKernelFromFile } from '../kernel'
import { createMemories, parseThinking, seededRandom } from '../match'
import type { Conditions, Contender, GameOutcome } from './types'

type Name = 'a' | 'b'

/** これを超えたら引き分けにする */
const MAX_PLIES = 256
/** 出だしの手数。偏りのない対局を集めるため、ここだけは弱い読みで無作為に指す */
const OPENING_PLIES = 8
/** 戦法のクセを測るときの出だし。長いと、戦法の手順を指せなくなる */
const STYLE_OPENING_PLIES = 2
const OPENING: Thinking = { depth: 1, quiescence: true, noise: 50 }
/** 画面での対局で、思考の受け渡しと描画にかかる時間の見込み。時計から引く */
const HANDOVER_MS = 100

function step(game: Game, random: () => number, thinking: Thinking): Game {
  const command = chooseMove(game.position, random, thinking, game)
  const result = command && playMove(game, command)
  if (!result?.ok) throw new Error(`指せない手を選んだ: ${JSON.stringify(command)}`)
  return result.game
}

/** その手番に使う考え方と、考えるのをやめる時間 */
function thinkingFor(
  who: Contender,
  limit: ReturnType<typeof clockLimit> | null,
  time?: TimeControl
) {
  if (typeof who === 'string') {
    if (time) throw new Error(`${who} には持ち時間を付けられない`)
    return { thinking: parseThinking(who), waitMs: 0 }
  }
  const { waitMs, stopAfterMs, thinksLonger } = cpuTurnTime(who, limit, time?.counting)
  return { thinking: (thinksLonger ? longThinkingOf : thinkingOf)(who), waitMs, stopAfterMs }
}

function playGame(
  memories: ReturnType<typeof createMemories>,
  opening: Game,
  sideOfA: Player,
  conditions: Conditions,
  random: () => number
): GameOutcome {
  const slowestMs = { a: 0, b: 0 }
  const spent: Record<Name, Spent> = { a: UNSPENT, b: UNSPENT }
  const nameOf = (player: Player): Name => (player === sideOfA ? 'a' : 'b')
  let game = opening
  memories.a.clear()
  memories.b.clear()
  try {
    while (game.status === 'playing' && game.kifu.length < MAX_PLIES) {
      const side = game.position.turn
      const name = nameOf(side)
      const time = conditions.timeFor && conditions.timeFor !== name ? undefined : conditions.time
      const limitAt = (thinkMs: number) =>
        time ? clockLimit(time, spent[name].chargedMs, thinkMs, spent[name].considerations) : null
      const { thinking, waitMs, stopAfterMs } = thinkingFor(conditions[name], limitAt(0), time)
      const started = performance.now()
      const deadline = started + (stopAfterMs ?? Infinity)
      const next = step(game, random, {
        ...thinking,
        memory: memories[name],
        style: name === 'a' ? conditions.styleA : undefined,
        isTimeUp: () => performance.now() >= deadline
      })
      const thinkMs = performance.now() - started
      slowestMs[name] = Math.max(slowestMs[name], thinkMs)
      // 実際には待たずに、画面での対局でかかるはずの時間を時計から引く
      const usedMs = Math.max(waitMs, thinkMs) + HANDOVER_MS
      if (limitAt(usedMs)?.timedOut) {
        game = timeout(game, side)
        break
      }
      if (time) spent[name] = spend(time, spent[name], usedMs)
      game = next
    }
  } catch (error) {
    const moves = game.kifu.map(({ notation }) => notation).join(' ')
    return {
      winner: null,
      end: 'error',
      plies: game.kifu.length,
      slowestMs,
      error: `${(error as Error).message}（${moves}）`
    }
  }
  const plies = game.kifu.length
  if (game.status !== 'finished') return { winner: null, end: 'maxPlies', plies, slowestMs }
  const { winner, endReason } = game.result
  if (
    endReason === 'resign' ||
    endReason === 'abandoned' ||
    endReason === 'moveLimit' ||
    endReason === 'stopped'
  ) {
    throw new Error(`CPU どうしでは起きない終わり方: ${endReason}`)
  }
  return { winner: winner && nameOf(winner), end: endReason, plies, slowestMs }
}

/** 1 組 = 2 局。平手は同じ出だしから先手と後手を入れ替え、駒落ちは出だしを変えて 2 局指す */
export function playCase(conditions: Conditions, pairs: number, seed: number): GameOutcome[] {
  const random = seededRandom(seed)
  const memories = createMemories()
  const plies = conditions.styleA ? STYLE_OPENING_PLIES : OPENING_PLIES
  const createOpening = (): Game => {
    let game = startGame(createGame(conditions.handicap ?? null))
    while (game.kifu.length < plies && game.status === 'playing') game = step(game, random, OPENING)
    return game
  }
  return Array.from({ length: pairs }, () => {
    const opening = createOpening()
    // A は上手（後手の側）
    if (conditions.handicap) {
      return [opening, createOpening()].map((game) =>
        playGame(memories, game, 'gote', conditions, random)
      )
    }
    return (['sente', 'gote'] as const).map((side) =>
      playGame(memories, opening, side, conditions, random)
    )
  }).flat()
}

if (process.argv[1]?.endsWith('playCase.ts')) {
  installKernelFromFile()
  const [conditions, pairs, seed] = process.argv.slice(2)
  console.log(JSON.stringify(playCase(JSON.parse(conditions), Number(pairs), Number(seed))))
}
