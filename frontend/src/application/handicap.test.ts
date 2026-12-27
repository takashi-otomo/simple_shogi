/** 駒落ち（#217）の対局の開始・記録・棋譜・形勢 */
import { describe, expect, it } from 'vitest'
import { turningPoints } from '../domain/cpu/analysis'
import { availableStyles, CPU_STYLES, type CpuStyle } from '../domain/cpu/style'
import { calculateStats } from '../domain/record/history'
import type { GameRecord } from '../domain/record/types'
import { DEFAULT_SETTINGS, displayName, normalizeSettings } from '../domain/settings/settings'
import { handicapPosition, sideTitle } from '../domain/shogi/handicap'
import { decodeRecords, encodeRecords } from '../infrastructure/storage/gameRecordCodec'
import { createCpuOpponent, playerNamesOf } from './cpuOpponent'
import { createGameSession, gameSessionReducer } from './gameSession'
import { exportRecordKif } from './kifu/exportKif'
import { STORIES } from '../domain/cpu/story'

const record: GameRecord = {
  id: 'game_1',
  startedAt: '2026-12-26T01:00:00.000Z',
  endedAt: '2026-12-26T01:10:00.000Z',
  winner: 'sente',
  endReason: 'perpetualCheck',
  totalMoves: 2,
  elapsedSeconds: 60,
  senteSeconds: 30,
  goteSeconds: 30,
  moves: ['3334', '7776'],
  handicap: 'two'
}

describe('対局の開始', () => {
  it('選んだ駒落ちの配置で始まり、上手の番になる', () => {
    const { game } = gameSessionReducer(createGameSession(), { type: 'START', handicap: 'two' })
    expect(game).toMatchObject({ status: 'playing', handicap: 'two' })
    expect(game.position).toEqual(handicapPosition('two'))
  })

  it('CPU が落とすなら CPU が上手、自分が落とすなら CPU が下手になる', () => {
    const choice = { ...DEFAULT_SETTINGS.cpu, side: 'sente' } as const
    const sideOf = (handicapSide: 'cpu' | 'human') =>
      createCpuOpponent(STORIES.komorebi, { ...choice, handicapSide }, () => 0, 'two').side
    expect([sideOf('cpu'), sideOf('human')]).toEqual(['gote', 'sente'])
  })

  it('落とした駒を使う戦法は選ばず、選んだ戦法が使えなければおまかせにする', () => {
    expect(availableStyles(null, 'gote')).toEqual(CPU_STYLES)
    expect(availableStyles('two', 'sente')).toEqual(CPU_STYLES)
    const without = (...missing: CpuStyle[]) =>
      CPU_STYLES.filter((style) => !missing.includes(style))
    // 角を動かす手順のある戦法
    expect(availableStyles('bishop', 'gote')).toEqual(
      without('yagura', 'ibisha-anaguma', 'mukaibisha', 'kakukoukan-shikenbisha')
    )
    expect(availableStyles('lance', 'gote')).toEqual(without('ibisha-anaguma'))
    expect(availableStyles('rook', 'gote')).toEqual([])
    const yagura = { ...DEFAULT_SETTINGS.cpu, character: 'yagura' } as const
    const cpu = createCpuOpponent(STORIES.komorebi, yagura, () => 0, 'rook')
    expect(cpu).toMatchObject({ character: { id: 'fuuta' }, style: null })
    const names = playerNamesOf({ ...DEFAULT_SETTINGS, handicap: 'rook' }, cpu)
    expect(names.gote).toBe('CPU（レベル 1）')
  })
})

describe('設定', () => {
  it('前の設定は平手として読み、知らない値は平手にする', () => {
    expect(normalizeSettings({}).handicap).toBeNull()
    expect(normalizeSettings({ handicap: 'king' }).handicap).toBeNull()
    expect(normalizeSettings({ handicap: 'six', cpu: { handicapSide: 'human' } })).toMatchObject({
      handicap: 'six',
      cpu: { handicapSide: 'human' }
    })
  })

  it('名前が空なら、駒落ちでは「下手」「上手」と呼ぶ', () => {
    const names = { sente: '', gote: '' }
    expect(displayName(names, 'sente', 'two')).toBe('下手')
    expect(displayName(names, 'gote', 'two')).toBe('上手')
    expect(sideTitle('gote', null)).toBe('後手')
  })
})

describe('記録と棋譜', () => {
  it('手合割を保存して読み戻せる。知らない手合割の記録は捨てる', () => {
    expect(decodeRecords(encodeRecords([record]))).toEqual([record])
    expect(decodeRecords(JSON.stringify([{ ...record, handicap: 'king' }]))).toEqual([])
  })

  it('KIF に手合割と「下手」「上手」を書き、上手から数えて終局の行を決める', () => {
    const lines = exportRecordKif(record, new Date()).text.split('\n')
    expect(lines).toContain('手合割：二枚落ち')
    expect(lines).toContain('下手：下手')
    expect(lines).toContain('上手：上手')
    expect(lines.slice(-4)).toEqual([
      '   1 ３四歩(33)',
      '   2 ７六歩(77)',
      '   3 反則負け',
      'まで2手で下手の勝ち'
    ])
  })

  it('先手・後手の勝率は、平手の対局だけで数える', () => {
    const even: GameRecord = { ...record, handicap: undefined, winner: 'gote' }
    const stats = calculateStats([record, record, even])
    expect(stats).toMatchObject({ total: 3, senteWinRate: 0, goteWinRate: 100, perpetualChecks: 3 })
  })
})

describe('形勢', () => {
  it('上手から指すので、1 手目は後手の側の手として見る', () => {
    const evaluations = [{ score: 1500 }, { score: 2100 }]
    expect(turningPoints(evaluations, 'gote')).toEqual([{ ply: 1, kind: 'swing' }])
    expect(turningPoints(evaluations, 'sente')).toEqual([])
  })
})
