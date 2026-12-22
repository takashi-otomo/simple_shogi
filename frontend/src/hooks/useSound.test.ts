import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SoundKind, SoundPlayer, SoundSettingRepository } from '../application/ports/sound'
import { useSound } from './useSound'

function setup(initial = true) {
  let saved = initial
  const player: SoundPlayer = { play: vi.fn<(kind: SoundKind) => void>() }
  const setting: SoundSettingRepository = {
    load: () => saved,
    save: (enabled) => {
      saved = enabled
    }
  }
  return { player, setting, render: () => renderHook(() => useSound(player, setting)) }
}

describe('useSound', () => {
  it.each([true, false])('保存した設定（%s）から始める', (saved) => {
    expect(setup(saved).render().result.current.enabled).toBe(saved)
  })

  it.each(['move', 'check'] as const)('%s: play で音を鳴らす', (kind) => {
    const { player, render } = setup()
    const { result } = render()
    act(() => result.current.play(kind))
    expect(player.play).toHaveBeenCalledExactlyOnceWith(kind)
  })

  it('enabled が false なら鳴らさない', () => {
    const { player, render } = setup()
    const { result } = render()
    act(() => result.current.setEnabled(false))
    act(() => result.current.play('move'))
    expect(result.current.enabled).toBe(false)
    expect(player.play).not.toHaveBeenCalled()
  })

  it('設定を保存し、次回に復元する', () => {
    const { setting, render } = setup()
    const { result } = render()
    act(() => result.current.setEnabled(false))
    expect(setting.load()).toBe(false)
    expect(render().result.current.enabled).toBe(false)
  })
})
