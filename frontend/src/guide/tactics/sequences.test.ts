import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame, type Game } from '../../domain/game/game'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import { TACTIC_MOVES, type TacticId } from './sequences'

/** 1 手を指す。指せなければ（成るかどうかの指定がない場合を含む）例外にする */
function play(game: Game, code: string): Game {
  const result = playMove(game, parseMoveCode(code))
  if (!result.ok) throw new Error(`${game.kifu.length + 1} 手目が指せません: ${code}`)
  return result.game
}

function replay(codes: readonly string[]): Game {
  return codes.reduce(play, startGame(createGame()))
}

/** docs/guide-tactics/<id>.md の最後の場面の手数。列はこれ以上の長さが必要 */
const LAST_SCENE_PLY: Record<TacticId, number> = {
  bougin: 21,
  yagura: 26,
  kakugawari: 20,
  aigakari: 16,
  yokofudori: 20,
  shikenbisha: 24,
  sangenbisha: 23,
  'gokigen-nakabisha': 22,
  mukaibisha: 23,
  'ibisha-anaguma': 19,
  gangi: 23,
  hayakurigin: 16,
  migishikenbisha: 18,
  'funagakoi-kyusen': 21,
  'hidari-mino': 25,
  'fujii-system': 19,
  'kakukoukan-shikenbisha': 21,
  'shikenbisha-anaguma': 23,
  aifuribisha: 19,
  onigoroshi: 12
}

describe('TACTIC_MOVES', () => {
  const ids = Object.keys(TACTIC_MOVES) as TacticId[]

  it('棒銀の最初の 7 手は試作で使うので変えない', () => {
    expect(TACTIC_MOVES.bougin.slice(0, 7)).toEqual([
      '2726',
      '8384',
      '2625',
      '8485',
      '3938',
      '4132',
      '3827'
    ])
  })

  it('棒銀は出典の共通の形（#72）: ▲１五銀から▲２四歩、△同歩▲同銀△同銀▲同飛で銀交換し、△２三歩▲２八飛で終わる', () => {
    expect(TACTIC_MOVES.bougin.slice(7)).toEqual([
      '3334', // △３四歩
      '2726', // ▲２六銀
      '3142', // △４二銀
      '6978', // ▲７八金（角の頭を守る）
      '4233', // △３三銀（２筋を守る）
      '2615', // ▲１五銀
      '1314', // △１四歩
      '2524', // ▲２四歩（仕掛け）
      '2324', // △同歩
      '1524', // ▲同銀
      '3324', // △同銀
      '2824', // ▲同飛（銀交換）
      'pawn*23', // △２三歩
      '2428' // ▲２八飛
    ])
  })

  it.each(ids)('%s: 最後の場面の手数以上の長さがある', (id) => {
    expect(TACTIC_MOVES[id].length).toBeGreaterThanOrEqual(LAST_SCENE_PLY[id])
  })

  it.each(ids)('%s: 1 手ずつ指せて、最後まで対局が終わらない', (id) => {
    const codes = TACTIC_MOVES[id]
    let game = startGame(createGame())
    codes.forEach((code, i) => {
      game = play(game, code)
      expect(game.status, `${i + 1} 手目 ${code}`).toBe('playing')
    })
    expect(game.kifu).toHaveLength(codes.length)
  })

  it.each(ids)('%s: 成れる手には成る・成らないを書いてある', (id) => {
    // 成りの確認が出る手は、符号に '+' か '=' が無いと replay が失敗する
    expect(() => replay(TACTIC_MOVES[id])).not.toThrow()
  })
})
