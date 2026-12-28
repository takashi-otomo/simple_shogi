import { describe, expect, it, vi } from 'vitest'
import { listLegalMoves } from '../domain/cpu/legalMoves'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import { createCpuWatch, createCpuOpponent, isCpuTurn, playerNamesOf } from './cpuOpponent'
import { cpuOf, isWatchOver, settingsInPlay, WATCH_MOVE_LIMIT, type CpuWatch } from './cpuWatch'
import { canUndo, createGameSession, gameSessionReducer, type GameSession } from './gameSession'
import { recordFinishedGame } from './recordFinishedGame'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { STORIES } from '../domain/cpu/story'

const watch: CpuWatch = {
  sente: { level: 2, style: 'bougin' },
  gote: { level: 8, style: 'yagura' }
}
const started = () => gameSessionReducer(createGameSession(), { type: 'START', cpu: watch })
const cpuMove = (session: GameSession, command: MoveCommand) =>
  gameSessionReducer(session, {
    type: 'CPU_MOVE',
    game: session.game,
    command,
    fallback: false
  })

/** 千日手にならないように、合法手を順に指し進めて、手数だけを増やした状態を作る */
function withMoves(session: GameSession, count: number): GameSession {
  const entry = cpuMove(session, listLegalMoves(session.game.position)[0]).game.kifu[0]
  return { ...session, game: { ...session.game, kifu: Array(count).fill(entry) } }
}

describe('観戦の対局', () => {
  it('両方の側が CPU で、それぞれのレベルと戦法を持つ', () => {
    expect(cpuOf(watch, 'sente')).toEqual({ side: 'sente', level: 2, style: 'bougin' })
    expect(cpuOf(watch, 'gote')).toEqual({ side: 'gote', level: 8, style: 'yagura' })
    expect(isCpuTurn(started())).toBe(true)
    const next = cpuMove(started(), {
      kind: 'move',
      from: { row: 6, col: 2 },
      to: { row: 5, col: 2 }
    })
    expect(next.game.kifu).toHaveLength(1)
    expect(isCpuTurn(next)).toBe(true)
  })

  it('設定から作り、おまかせは、来た人物とそのレベルに決める', () => {
    const created = createCpuWatch(
      STORIES.komorebi,
      { ...DEFAULT_SETTINGS.watch, gote: { level: 5, character: 'yagura', style: 'random' } },
      () => 0
    )
    expect(created.sente).toEqual({
      level: 1,
      character: komorebiMember('fuuta'),
      style: null,
      taste: 'pawn'
    })
    expect(created.gote).toEqual({
      level: 18,
      character: komorebiMember('yagura'),
      style: 'yagura'
    })
  })

  it('自由対戦では、先手と後手の強さと戦法を別々に決める', () => {
    const watch = {
      sente: { level: 6, character: 'ginta', style: 'shikenbisha' },
      gote: { level: 3, character: 'random', style: 'random' },
      speed: 'normal'
    } as const
    expect(createCpuWatch(null, watch, () => 0)).toEqual({
      sente: { level: 6, style: 'shikenbisha' },
      gote: { level: 3, style: null }
    })
  })

  it('対局者名は両方とも CPU の名前', () => {
    expect(playerNamesOf(DEFAULT_SETTINGS, watch)).toEqual({
      sente: 'CPU（棒銀・レベル 2）',
      gote: 'CPU（矢倉・レベル 8）'
    })
  })

  it('手番の CPU が投了すると、相手の CPU の勝ちで終わる', () => {
    const session = started()
    const resigned = gameSessionReducer(session, { type: 'CPU_RESIGN', game: session.game })
    expect(resigned.game).toMatchObject({
      status: 'finished',
      result: { winner: 'gote', endReason: 'resign' }
    })
  })

  it('人は駒を選べず、待ったも投了もできない', () => {
    const session = started()
    const select = gameSessionReducer(session, {
      type: 'SELECT_SQUARE',
      square: { row: 6, col: 2 }
    })
    expect(select).toBe(session)
    expect(gameSessionReducer(session, { type: 'RESIGN' })).toBe(session)
    const moved = cpuMove(session, listLegalMoves(session.game.position)[0])
    expect(canUndo(moved)).toBe(false)
    expect(gameSessionReducer(moved, { type: 'UNDO' })).toBe(moved)
  })

  it(`${256}手で打ち切り、知らせる。終局の結果は作らない`, () => {
    expect(WATCH_MOVE_LIMIT).toBe(256)
    const before = withMoves(started(), WATCH_MOVE_LIMIT - 1)
    expect(isWatchOver(before)).toBe(false)
    const last = cpuMove(before, listLegalMoves(before.game.position)[0])
    expect(last.game.kifu).toHaveLength(WATCH_MOVE_LIMIT)
    expect(last.game.status).toBe('playing')
    expect(last.notice).toEqual({ kind: 'watchLimit' })
    expect(isWatchOver(last)).toBe(true)
    expect(isCpuTurn(last)).toBe(false)
    const select = gameSessionReducer(last, { type: 'SELECT_SQUARE', square: { row: 2, col: 2 } })
    expect(select).toBe(last)
  })

  it('人と指す対局は、手数で打ち切らない', () => {
    const cpu = createCpuOpponent(
      STORIES.komorebi,
      { ...DEFAULT_SETTINGS.cpu, side: 'gote' },
      () => 0
    )
    const session = gameSessionReducer(createGameSession(), { type: 'START', cpu })
    expect(isWatchOver(withMoves(session, WATCH_MOVE_LIMIT))).toBe(false)
  })

  it('平手・持ち時間なしで指し、ほかの対局の設定はそのまま残す', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      opponent: 'watch' as const,
      handicap: 'six' as const,
      timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
    }
    expect(settingsInPlay(settings)).toEqual({
      ...settings,
      handicap: null,
      timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
    })
    const vsHuman = { ...settings, opponent: 'human' as const }
    expect(settingsInPlay(vsHuman)).toBe(vsHuman)
    const free = { ...settings, opponent: 'cpu' as const, mode: 'free' as const }
    expect(settingsInPlay(free)).toBe(free)
    // ストーリーの人物とは、いつも平手。持ち時間は使う
    const story = { ...free, mode: 'story' as const }
    expect(settingsInPlay(story)).toEqual({ ...story, handicap: null })
  })

  it('終局しても、対局履歴には足さない', () => {
    const add = vi.fn()
    const session = gameSessionReducer(started(), { type: 'TIMEOUT', loser: 'sente' })
    recordFinishedGame(
      { records: { add }, clock: { now: () => new Date(0) } },
      {
        game: session.game,
        clock: { elapsed: 0, sente: 0, gote: 0, currentThink: 0, limits: null, timedOut: null },
        startedAt: new Date(0),
        settings: DEFAULT_SETTINGS,
        cpu: watch
      }
    )
    expect(add).not.toHaveBeenCalled()
  })
})
