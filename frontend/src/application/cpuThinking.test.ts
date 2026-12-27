import { describe, expect, it } from 'vitest'
import { chooseMove } from '../domain/cpu/chooseMove'
import { longThinkingOf, thinkingOf } from '../domain/cpu/levels'
import { createGame, startGame } from '../domain/game/game'
import { answerCpuRequest, cpuRequestOf } from './cpuThinking'

const game = startGame(createGame())

describe('CPU の 1 手の考え方', () => {
  it('レベルと時間から依頼を作る。時間に余裕があるときだけ、長い読みにする', () => {
    const seat = { level: 9, style: 'bougin' } as const
    const usual = cpuRequestOf(game, seat, { thinksLonger: false })
    expect(usual.thinking).toEqual({ ...thinkingOf(9), style: 'bougin' })
    expect(usual.past).toBe(game)
    const longer = cpuRequestOf(game, seat, { thinksLonger: true, stopAfterMs: 5000 })
    expect(longer.thinking).toEqual({ ...longThinkingOf(9), style: 'bougin' })
    expect(longer.stopAfterMs).toBe(5000)
  })

  it('人物ではなくクセを受け取り、レベルを変えても、好きな手は変わらない', () => {
    const seat = { level: 9, style: null, taste: 'pawn' } as const
    expect(cpuRequestOf(game, seat, { thinksLonger: false }).thinking.taste).toBe('pawn')
  })

  it('同じ局面と乱数なら、読みで選んだ手をそのまま指す', () => {
    const request = cpuRequestOf(game, { level: 4, style: null }, { thinksLonger: false })
    const random = () => 0.3
    expect(answerCpuRequest(request, random)).toEqual(
      chooseMove(game.position, random, thinkingOf(4), game)
    )
  })

  it('止められたら、レベル 10 でもすぐに手を返す', () => {
    const request = cpuRequestOf(game, { level: 10, style: null }, { thinksLonger: false })
    const started = performance.now()
    expect(
      answerCpuRequest(
        request,
        () => 0.5,
        () => true
      )
    ).not.toBeNull()
    expect(performance.now() - started).toBeLessThan(1000)
  })
})
