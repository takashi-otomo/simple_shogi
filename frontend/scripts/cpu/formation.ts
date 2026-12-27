/**
 * 戦法のクセを付けた CPU が、目標の形になる割合を測る。
 * 使い方: npx tsx scripts/cpu/formation.ts <段階> <戦法ごとの局数> [乱数の種] [戦法]
 * 相手は同じ段階で、どの戦法も順に使う（普通に駒組みをする相手の代わり）。先手と後手は交互
 */
import { chooseMove } from '../../src/domain/cpu/chooseMove'
import { thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { CPU_STYLES, type CpuStyle } from '../../src/domain/cpu/style'
import { createGame, playMove, startGame } from '../../src/domain/game/game'
import { parseSquare } from '../../src/domain/shogi/square'
import type { Board, PieceType, Player } from '../../src/domain/shogi/types'
import { seededRandom } from './match'

/** この手数までに、一度でも目標の形になれば数える */
const PLIES = 60

/** 先手から見た目標の形。どのマスに何があるか（1 つのマスに複数書いたら、どれかでよい） */
const GOALS: Record<CpuStyle, readonly { piece: PieceType; squares: readonly string[] }[]> = {
  bougin: [{ piece: 'silver', squares: ['26', '15', '24'] }],
  yagura: [
    { piece: 'silver', squares: ['77'] },
    { piece: 'gold', squares: ['78'] },
    { piece: 'king', squares: ['88', '78', '79'] }
  ],
  shikenbisha: [
    { piece: 'rook', squares: ['68'] },
    { piece: 'king', squares: ['28'] },
    { piece: 'silver', squares: ['38'] }
  ],
  'ibisha-anaguma': [
    { piece: 'king', squares: ['99'] },
    { piece: 'silver', squares: ['88'] }
  ],
  gangi: [
    { piece: 'silver', squares: ['67'] },
    { piece: 'silver', squares: ['47', '57', '56'] },
    { piece: 'gold', squares: ['78'] }
  ],
  sangenbisha: [
    { piece: 'rook', squares: ['78', '76'] },
    { piece: 'king', squares: ['28'] },
    { piece: 'silver', squares: ['38'] }
  ],
  hayakurigin: [{ piece: 'silver', squares: ['46', '35'] }],
  mukaibisha: [
    { piece: 'rook', squares: ['88'] },
    { piece: 'king', squares: ['28'] },
    { piece: 'silver', squares: ['38'] }
  ],
  'gokigen-nakabisha': [
    { piece: 'rook', squares: ['58'] },
    { piece: 'king', squares: ['28'] },
    { piece: 'silver', squares: ['38'] }
  ],
  migishikenbisha: [
    { piece: 'rook', squares: ['48'] },
    { piece: 'silver', squares: ['46', '45', '56'] }
  ],
  'kakukoukan-shikenbisha': [
    { piece: 'rook', squares: ['68'] },
    { piece: 'king', squares: ['28'] },
    { piece: 'silver', squares: ['38'] }
  ],
  'shikenbisha-anaguma': [
    { piece: 'rook', squares: ['68'] },
    { piece: 'king', squares: ['19'] },
    { piece: 'silver', squares: ['28'] }
  ]
}

function reached(board: Board, player: Player, style: CpuStyle): boolean {
  return GOALS[style].every(({ piece, squares }) =>
    squares.some((code) => {
      const { row, col } = parseSquare(code)
      const cell = player === 'sente' ? board[row][col] : board[8 - row][8 - col]
      return cell?.owner === player && cell.type === piece
    })
  )
}

const [levelText, gamesText, seed = '1', only] = process.argv.slice(2)
const level = Number(levelText)
const games = Number(gamesText)
const random = seededRandom(Number(seed))
const base = thinkingOf(level as CpuLevel)
for (const style of CPU_STYLES.filter((value) => !only || value === only)) {
  const count = { sente: 0, gote: 0 }
  for (let i = 0; i < games; i += 1) {
    const side: Player = i % 2 === 0 ? 'sente' : 'gote'
    const opponentStyle = CPU_STYLES[(i >> 1) % CPU_STYLES.length]
    let game = startGame(createGame())
    while (game.status === 'playing' && game.kifu.length < PLIES) {
      const own = game.position.turn === side
      const thinking = { ...base, style: own ? style : opponentStyle }
      const command = chooseMove(game.position, random, thinking, game)
      const result = command && playMove(game, command)
      if (!result?.ok) throw new Error('CPU が指せない手を選びました')
      game = result.game
      if (reached(game.position.board, side, style)) {
        count[side] += 1
        break
      }
    }
  }
  const total = count.sente + count.gote
  console.log(JSON.stringify({ level, style, games, rate: total / games, ...count }))
}
