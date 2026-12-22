import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBrowserFileSaver, createClipboardWriter } from './kifuOutput'

const kif = '手数----指手---------消費時間--\n   1 ７六歩(77)'

describe('createClipboardWriter', () => {
  const setClipboard = (value: unknown) =>
    Object.defineProperty(navigator, 'clipboard', { value, configurable: true })

  it('クリップボードに書き込む', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    await createClipboardWriter().write(kif)
    expect(writeText).toHaveBeenCalledExactlyOnceWith(kif)
  })

  it('拒否されたとき・使えない環境では、失敗を返す', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    await expect(createClipboardWriter().write(kif)).rejects.toThrow('denied')
    setClipboard(undefined)
    await expect(createClipboardWriter().write(kif)).rejects.toThrow()
  })
})

describe('createBrowserFileSaver', () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:test')
  const revokeObjectURL = vi.fn()

  beforeEach(() => {
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('指定したファイル名で、UTF-8 の Blob をダウンロードし、URL を片付ける', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    createBrowserFileSaver().save('shogi_20261219_1000.kifu', kif)
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('text/plain;charset=utf-8')
    expect(await blob.text()).toBe(kif)
    expect(click).toHaveBeenCalledTimes(1)
    expect(click.mock.contexts[0]).toHaveProperty('download', 'shogi_20261219_1000.kifu')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
    expect(document.querySelector('a[download]')).toBeNull()
  })
})
