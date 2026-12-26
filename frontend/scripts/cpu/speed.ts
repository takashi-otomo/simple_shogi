/**
 * 段階ごとに、1 手にかかる時間を測る。使い方: npx tsx scripts/cpu/speed.ts <段階>...
 * 局面は、段階 5 どうしの対局を 20 手ごとに切り出したもの（どの段階でも同じ局面）
 */
import { chooseMove } from '../../src/domain/cpu/chooseMove'
import { thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { seededRandom } from './match'

const games: Game[] = []
for (const seed of [1, 2, 3]) {
  const random = seededRandom(seed)
  let game = startGame(createGame())
  while (game.status === 'playing' && game.kifu.length <= 120) {
    if (game.kifu.length % 20 === 0) games.push(game)
    const command = chooseMove(game.position, random, thinkingOf(5), game)
    const result = command && playMove(game, command)
    if (!result?.ok) break
    game = result.game
  }
}
for (const level of process.argv.slice(2).map(Number)) {
  const times = games.map((game) => {
    const started = performance.now()
    chooseMove(game.position, seededRandom(1), thinkingOf(level as CpuLevel), game)
    return performance.now() - started
  })
  times.sort((a, b) => a - b)
  const ms = (value: number) => Math.round(value)
  console.log(
    JSON.stringify({
      level,
      positions: times.length,
      median: ms(times[times.length >> 1]),
      max: ms(times[times.length - 1])
    })
  )
}
