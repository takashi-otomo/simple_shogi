/**
 * 段階ごとに、1 手にかかる時間を測る。使い方: npx tsx scripts/cpu/speed.ts [--wasm] <段階>...
 * --wasm を付けると、段階 11 からの読みを WebAssembly の版で動かす
 * 局面は、段階 5 どうしの対局を 20 手ごとに切り出したもの（どの段階でも同じ局面）
 */
import { chooseMove } from '../../src/domain/cpu/chooseMove'
import { thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { installKernelFromFile } from './kernel'
import { seededRandom } from './match'

const usesWasm = process.argv.includes('--wasm')
if (usesWasm) installKernelFromFile()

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
for (const level of process.argv
  .slice(2)
  .filter((arg) => arg !== '--wasm')
  .map(Number)) {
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
      wasm: usesWasm,
      positions: times.length,
      mean: ms(times.reduce((sum, time) => sum + time, 0) / times.length),
      median: ms(times[times.length >> 1]),
      max: ms(times[times.length - 1])
    })
  )
}
