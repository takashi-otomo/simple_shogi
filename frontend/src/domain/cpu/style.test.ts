import { describe, expect, it } from 'vitest'
import { TACTIC_MOVES } from '../../guide/tactics/sequences'
import { createGame, playMove, startGame, type Game } from '../game/game'
import { parseMoveCode } from '../shogi/moveCode'
import { chooseMove, type Thinking } from './chooseMove'
import { CPU_STYLES, STYLE_MOVES, plannedMoves, type CpuStyle } from './style'

const play = (codes: readonly string[]): Game =>
  codes.reduce((game, code) => {
    const result = playMove(game, parseMoveCode(code))
    if (!result.ok) throw new Error(`指せない手: ${code}`)
    return result.game
  }, startGame(createGame()))

const planned = (style: CpuStyle, codes: readonly string[]) => {
  const game = play(codes)
  return plannedMoves(game.position, game.kifu, style)[0]
}

describe('戦法のクセ', () => {
  it.each(CPU_STYLES)('%s の駒組みは、遊び方ガイドの先手の指し手から取っている', (style) => {
    const guide = TACTIC_MOVES[style].filter((_, i) => i % 2 === 0)
    expect(guide.slice(0, STYLE_MOVES[style].length)).toEqual(STYLE_MOVES[style])
  })

  it('先手なら、手順の最初の手から始める', () => {
    expect(planned('bougin', [])).toMatchObject(parseMoveCode('2726'))
  })

  it('後手なら、盤を 180 度回した手になる', () => {
    expect(planned('bougin', ['7776'])).toMatchObject(parseMoveCode('8384'))
    expect(planned('shikenbisha', ['2726'])).toMatchObject(parseMoveCode('3334'))
  })

  it('指し終えた手の次に進む。同じマスの間を動く別の駒の手とは区別する', () => {
    const codes = ['2726', '3334', '2625', '4344', '3938', '5354', '3827', '6364']
    // ２七から２六へ、歩ではなく銀が進む
    expect(planned('bougin', codes)).toMatchObject(parseMoveCode('2726'))
  })

  it('いま指せない手は飛ばす', () => {
    // ７八に金がいるので、矢倉の「７九の銀を７八へ」は指せない
    expect(planned('yagura', ['7776', '3334', '6766', '4344', '6978', '5354'])).toMatchObject(
      parseMoveCode('5968')
    )
  })

  it('序盤を過ぎたら、手順は使わない', () => {
    const shuffle = ['2838', '8272', '3828', '7282']
    const codes = Array.from({ length: 52 }, (_, i) => shuffle[i % 4])
    // 千日手にならないよう、履歴の長さだけを見る
    const game = play(codes.slice(0, 4))
    const kifu = Array.from({ length: 52 }, (_, i) => game.kifu[i % 4])
    expect(plannedMoves(game.position, kifu, 'bougin')).toEqual([])
  })
})

describe('chooseMove とクセ', () => {
  const thinking: Thinking = { depth: 1, quiescence: true }
  const choose = (codes: readonly string[], style: CpuStyle, noise = 0) => {
    const game = play(codes)
    return chooseMove(game.position, () => 0.3, { ...thinking, noise, style }, game)
  }

  it('損をしないなら、戦法の手を指す。ゆらぎが大きくても指す', () => {
    expect(choose([], 'shikenbisha')).toMatchObject(parseMoveCode('7776'))
    expect(choose([], 'shikenbisha', 2000)).toMatchObject(parseMoveCode('7776'))
  })

  it('次の手順が損なら飛ばして、その先の手順を指す', () => {
    // ４四歩と３三角がいるので、▲４五歩は歩を損する。▲３六歩から桂馬の準備に進む
    const codes = '7776 3334 2848 4344 4746 2233 3938 8242 3847 5162'.split(' ')
    expect(planned('migishikenbisha', codes)).toMatchObject(parseMoveCode('4645'))
    expect(choose(codes, 'migishikenbisha')).toMatchObject(parseMoveCode('3736'))
  })

  it('駒をただで取られるときは、戦法の手より損得を優先する', () => {
    // 後手の角が８八の角を取って馬になった。取り返さずに駒組みを続けない
    const taken = choose(['7776', '3334', '2726', '2288+'], 'shikenbisha')
    expect(taken).toMatchObject({ to: { row: 7, col: 1 } })
  })
})
