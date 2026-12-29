import { describe, expect, it } from 'vitest'
import { chooseMove } from '../domain/cpu/chooseMove'
import { longThinkingOf, thinkingOf } from '../domain/cpu/levels'
import { createGame, playMove, startGame, type Game } from '../domain/game/game'
import { answerCpuRequest, cpuRequestOf, randomOf, thinkOver } from './cpuThinking'
import type { CpuChoice } from './ports/cpuPlayer'
import type { CpuLevel } from '../domain/cpu/levels'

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

  describe('SEED を渡した対局', () => {
    const answer = (at: Game, level: CpuLevel): CpuChoice | null => {
      const request = cpuRequestOf(at, { level, style: null }, { thinksLonger: false }, 'seed')
      return answerCpuRequest(request, randomOf(request))
    }
    const play = (at: Game, choice: CpuChoice | null): Game => {
      if (!choice || choice === 'resign') throw new Error('指す手がありません')
      const command =
        choice.kind === 'move' ? { ...choice, promote: choice.promote ?? false } : choice
      const played = playMove(at, command)
      if (!played.ok) throw new Error(played.reason)
      return played.game
    }

    it('レベルを混ぜて逆の順に計算し直しても、同じ手になる', () => {
      const levels: readonly CpuLevel[] = [1, 4, 6, 8, 11, 12, 13]
      const asked: { at: Game; level: CpuLevel; choice: CpuChoice | null }[] = []
      let at = game
      for (let ply = 0; ply < 42; ply += 1) {
        const level = levels[ply % levels.length]
        const choice = answer(at, level)
        asked.push({ at, level, choice })
        at = play(at, choice)
      }
      for (const { at: before, level, choice } of asked.reverse()) {
        expect(answer(before, level)).toEqual(choice)
      }
    })

    it('時間で切り上げた手も、やめた所が分かれば、時計を見ずに同じ手になる', () => {
      const seat = { level: 16, style: null } as const
      let stopped = 0
      for (const stopAfterMs of [0, 5, 20, 60]) {
        const request = cpuRequestOf(game, seat, { thinksLonger: false, stopAfterMs }, 'seed')
        const { choice, score, stoppedAt } = thinkOver(request)
        if (stoppedAt === null) continue
        stopped += 1
        const again = cpuRequestOf(game, seat, { thinksLonger: false }, 'seed')
        expect(thinkOver(again, stoppedAt)).toEqual({ choice, score, stoppedAt })
      }
      expect(stopped).toBeGreaterThan(1)
    })

    it('SEED がなければ、これまでどおり毎回違う乱数を使う', () => {
      const request = cpuRequestOf(game, { level: 1, style: null }, { thinksLonger: false })
      expect(request.seed).toBeUndefined()
      expect(randomOf(request)).toBe(Math.random)
    })
  })
})
