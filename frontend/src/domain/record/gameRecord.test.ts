import { describe, expect, it } from 'vitest'
import { createGame, startGame, type Game, type GameResult } from '../game/game'
import { replayMoveCodes } from '../game/replay'
import type { ClockState } from '../clock/types'
import type { GameRecord } from './types'
import { createGameRecord, isReplayable } from './gameRecord'

const CODES = ['7776', '3334', '8822+']
const finished = (result: GameResult): Game => ({
  ...startGame(createGame()),
  status: 'finished',
  result,
  kifu: replayMoveCodes(CODES).entries
})
const clock: ClockState = {
  elapsed: 65,
  sente: 40,
  gote: 25,
  currentThink: 0,
  limits: null,
  timedOut: null
}
const settings = {
  players: { sente: 'あ', gote: '' },
  timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
}
const startedAt = new Date('2026-12-22T01:00:00.000Z')
const endedAt = new Date('2026-12-22T01:01:05.000Z')
const RESIGN: GameResult = { winner: 'gote', endReason: 'resign' }

const create = (overrides: Partial<Parameters<typeof createGameRecord>[0]> = {}) =>
  createGameRecord({
    id: 'game_1',
    game: finished(RESIGN),
    clock,
    startedAt,
    endedAt,
    settings,
    ...overrides
  })

describe('createGameRecord', () => {
  it('終局した対局から、保存する項目をすべて作る（項目の並びも決まっている）', () => {
    expect(JSON.stringify(create())).toBe(
      JSON.stringify({
        id: 'game_1',
        startedAt: '2026-12-22T01:00:00.000Z',
        endedAt: '2026-12-22T01:01:05.000Z',
        winner: 'gote',
        endReason: 'resign',
        totalMoves: 3,
        elapsedSeconds: 65,
        senteSeconds: 40,
        goteSeconds: 25,
        moves: CODES,
        players: settings.players,
        timeControl: settings.timeControl
      })
    )
  })

  it.each<GameResult>([
    RESIGN,
    { winner: 'sente', endReason: 'checkmate' },
    { winner: null, endReason: 'repetition' },
    { winner: 'sente', endReason: 'timeout' }
  ])('終局の結果を写す（%j）', (result) => {
    expect(create({ game: finished(result) })).toMatchObject(result)
  })

  it('終局していない対局からは作れない', () => {
    expect(() => create({ game: startGame(createGame()) })).toThrow('終局していない')
  })

  it('手数は、指し手の列の長さと必ず同じ', () => {
    const record = create()
    expect(record.totalMoves).toBe(record.moves?.length)
  })

  it('終了が開始より前なら、開始と同じ時刻にそろえる', () => {
    expect(create({ endedAt: new Date(startedAt.getTime() - 1) }).endedAt).toBe(
      startedAt.toISOString()
    )
  })

  it('秒は 0 以上の整数にそろえる', () => {
    const record = create({ clock: { ...clock, elapsed: -3, sente: 1.9, gote: -0.5 } })
    expect([record.elapsedSeconds, record.senteSeconds, record.goteSeconds]).toEqual([0, 1, 0])
  })
})

describe('isReplayable', () => {
  it('指し手の列がある記録だけ再生できる', () => {
    const record: GameRecord = create()
    expect(isReplayable(record)).toBe(true)
    expect(isReplayable({ ...record, moves: undefined })).toBe(false)
  })
})

describe('createGameRecord の待った', () => {
  it('待ったを使った対局だけ、usedUndo を残す', () => {
    expect(create({ usedUndo: true }).usedUndo).toBe(true)
    expect(create({ usedUndo: false })).not.toHaveProperty('usedUndo')
  })
})
