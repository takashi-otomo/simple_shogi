import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFullscreen } from './useFullscreen'

/** jsdom にはない全画面の機能を、document に足す */
function stubFullscreen(enabled: boolean) {
  let element: Element | null = null
  const change = (next: Element | null) => {
    element = next
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }
  const request = vi.fn(() => change(document.documentElement))
  const exit = vi.fn(() => change(null))
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled })
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element })
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit })
  Object.defineProperty(document.documentElement, 'requestFullscreen', {
    configurable: true,
    value: request
  })
  return { request, exit, change }
}

afterEach(() => {
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen'])
    Reflect.deleteProperty(document, key)
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
})

describe('useFullscreen', () => {
  it('対応していないブラウザ（iPhone の Safari など）では null', () => {
    expect(renderHook(() => useFullscreen()).result.current).toBeNull()
    stubFullscreen(false)
    expect(renderHook(() => useFullscreen()).result.current).toBeNull()
  })

  it('全画面にして、戻せる', () => {
    const { request, exit } = stubFullscreen(true)
    const { result } = renderHook(() => useFullscreen())
    expect(result.current?.active).toBe(false)
    act(() => result.current?.toggle())
    expect(request).toHaveBeenCalledOnce()
    expect(result.current?.active).toBe(true)
    act(() => result.current?.toggle())
    expect(exit).toHaveBeenCalledOnce()
    expect(result.current?.active).toBe(false)
  })

  it('端末の「戻る」などで全画面が終わっても、表示が合う', () => {
    const { change } = stubFullscreen(true)
    const { result } = renderHook(() => useFullscreen())
    act(() => result.current?.toggle())
    act(() => void change(null))
    expect(result.current?.active).toBe(false)
  })

  it('ブラウザが断っても、エラーにしない', async () => {
    const { request } = stubFullscreen(true)
    request.mockRejectedValueOnce(new TypeError('denied'))
    const { result } = renderHook(() => useFullscreen())
    await act(async () => result.current?.toggle())
    expect(result.current?.active).toBe(false)
  })
})
