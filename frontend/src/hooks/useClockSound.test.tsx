import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGameSession } from '../application/gameSession'
import type { SoundKind } from '../application/ports/sound'
import { createGame } from '../domain/game/game'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import type { TimeControl } from '../domain/clock/types'
import { renderApp } from '../test/renderApp'

const play = vi.fn<(kind: SoundKind) => void>()

function start(timeControl: TimeControl, { sound = true, cpuSente = false } = {}) {
  const session = createGameSession({ ...createGame(), status: 'playing' })
  renderApp({
    initialSession: cpuSente
      ? { ...session, cpu: { side: 'sente', level: 1, style: null } }
      : session,
    services: {
      soundPlayer: { play },
      soundSetting: { load: () => sound, save: () => {} },
      settings: { load: () => ({ ...DEFAULT_SETTINGS, timeControl }), save: () => {} },
      // CPU の番のままにするため、指し手を返さない
      cpu: { choose: () => new Promise<never>(() => {}) }
    }
  })
}

const advance = (ms: number) => {
  for (let passed = 0; passed < ms; passed += 200) {
    act(() => {
      vi.advanceTimersByTime(200)
    })
  }
}

const played = () => play.mock.calls.map(([kind]) => kind)

describe('時間切れが近い音', () => {
  const byoyomi = { mainSeconds: 0, byoyomiSeconds: 12 }

  beforeEach(() => {
    play.mockClear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('人の手番で、10 秒の音と 5 秒からの音を 1 回ずつ鳴らす', () => {
    start(byoyomi)
    advance(11_800)
    expect(played()).toEqual(['tenSeconds', ...Array(5).fill('countdown')])
  })

  it('「音 なし」では鳴らさない', () => {
    start(byoyomi, { sound: false })
    advance(11_800)
    expect(play).not.toHaveBeenCalled()
  })

  it('CPU の番では鳴らさない', () => {
    start(byoyomi, { cpuSente: true })
    advance(11_800)
    expect(play).not.toHaveBeenCalled()
  })
})
