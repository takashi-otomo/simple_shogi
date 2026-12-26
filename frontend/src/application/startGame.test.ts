import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import { startGame } from './startGame'

const now = new Date('2026-12-22T01:00:00.000Z')
const clock = { now: () => now }
const chosen = {
  ...DEFAULT_SETTINGS,
  players: { sente: 'あ', gote: 'い' },
  timeControl: { mainSeconds: 600, byoyomiSeconds: 0 }
}
const current = { ...chosen, players: { sente: '', gote: '' } }

describe('startGame', () => {
  it('選んだ設定を保存し、その設定と開始時刻を返す', () => {
    const save = vi.fn()
    const result = startGame({ settings: { save }, clock }, { current, chosen })
    expect(save).toHaveBeenCalledExactlyOnceWith(chosen)
    expect(result).toEqual({ settings: chosen, startedAt: now })
  })

  it('設定を選ばなければ、いまの設定で始め、保存しない', () => {
    const save = vi.fn()
    const result = startGame({ settings: { save }, clock }, { current })
    expect(save).not.toHaveBeenCalled()
    expect(result).toEqual({ settings: current, startedAt: now })
  })
})
