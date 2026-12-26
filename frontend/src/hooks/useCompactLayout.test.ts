import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COMPACT_QUERY, useCompactLayout } from './useCompactLayout'

function stubMatchMedia(initial: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: initial,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
  }
  const matchMedia = vi.fn(() => media)
  vi.stubGlobal('matchMedia', matchMedia)
  return {
    matchMedia,
    listeners,
    change(next: boolean) {
      media.matches = next
      listeners.forEach((listener) => listener())
    }
  }
}

describe('useCompactLayout', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('matchMedia がなければ、PC の扱いにする', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(renderHook(() => useCompactLayout()).result.current).toBe(false)
  })

  it('幅 599px 以下か、高さ 500px 以下の横長を、スマホの扱いにする', () => {
    const { matchMedia } = stubMatchMedia(true)
    expect(renderHook(() => useCompactLayout()).result.current).toBe(true)
    expect(matchMedia).toHaveBeenCalledWith(COMPACT_QUERY)
    expect(COMPACT_QUERY).toBe(
      '(max-width: 599px), (max-height: 500px) and (orientation: landscape)'
    )
  })

  it('画面の大きさが変わると追従し、外すと監視をやめる', () => {
    const media = stubMatchMedia(false)
    const { result, unmount } = renderHook(() => useCompactLayout())
    act(() => media.change(true))
    expect(result.current).toBe(true)
    unmount()
    expect(media.listeners.size).toBe(0)
  })
})
