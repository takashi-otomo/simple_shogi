/**
 * 好きな手のクセ（src/domain/cpu/taste.ts）を測る。手元だけで使う。
 * 使い方: npx tsx scripts/cpu/tastes.ts <段階> <クセ> <組の数> [乱数の種]
 * 同じ段階の「クセあり」と「クセなし」を対局させ、勝率と、好きな手を指した割合を出す。
 * 1 組 = 先手と後手を入れ替えた 2 局。割合は 1 局の 1 手目から 60 手目までで数える
 */
import { chooseMove } from '../../src/domain/cpu/chooseMove'
import { thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { tasteOf, type CpuTaste } from '../../src/domain/cpu/taste'
import { createGame, playMove, startGame } from '../../src/domain/game/game'
import { seededRandom } from './match'

const MAX_PLIES = 256
const COUNTED_PLIES = 60

const [levelText, tasteText, pairs, seed = '1'] = process.argv.slice(2)
const level = Number(levelText) as CpuLevel
const taste = tasteText as CpuTaste
const random = seededRandom(Number(seed))
const games = Number(pairs) * 2
let points = 0
const liked = { with: [0, 0], without: [0, 0] }
for (let i = 0; i < games; i += 1) {
  const side = i % 2 === 0 ? 'sente' : 'gote'
  let game = startGame(createGame())
  while (game.status === 'playing' && game.kifu.length < MAX_PLIES) {
    const own = game.position.turn === side
    const thinking = { ...thinkingOf(level), taste: own ? taste : undefined }
    const command = chooseMove(game.position, random, thinking, game)
    if (!command) throw new Error('指せる手がありません')
    if (game.kifu.length < COUNTED_PLIES) {
      const count = liked[own ? 'with' : 'without']
      count[0] += tasteOf(game.position, command, taste) > 0 ? 1 : 0
      count[1] += 1
    }
    const result = playMove(game, command)
    if (!result.ok) throw new Error('CPU が指せない手を選びました')
    game = result.game
  }
  const winner = game.status === 'finished' ? game.result.winner : null
  points += winner === null ? 0.5 : winner === side ? 1 : 0
}
const rate = points / games
const percent = ([count, total]: number[]) => Math.round((count / total) * 1000) / 10
console.log(
  JSON.stringify({
    level,
    taste,
    games,
    rate: Math.round(rate * 1000) / 1000,
    error: Math.round(1960 * Math.sqrt((rate * (1 - rate)) / games)) / 1000,
    likedPercent: percent(liked.with),
    likedPercentWithout: percent(liked.without)
  })
)
