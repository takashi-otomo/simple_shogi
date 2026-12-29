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

describe('startGame', () => {
  it('選んだ設定を保存し、その設定と開始時刻を返す', () => {
    const save = vi.fn()
    const result = startGame({ settings: { save }, clock }, chosen)
    expect(save).toHaveBeenCalledExactlyOnceWith(chosen)
    expect(result).toEqual({ settings: chosen, startedAt: now })
  })
})
