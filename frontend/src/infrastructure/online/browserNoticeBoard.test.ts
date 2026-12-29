import { describe, expect, it, vi } from 'vitest'
import { browserNoticeBoard } from './browserNoticeBoard'

const NOTICE = { id: 'a', text: '新しいストーリーを足しました。', important: false }

describe('お知らせを読む', () => {
  it('形の正しいものだけを返す', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ notices: [NOTICE, { id: 1 }, null] })
    )
    expect(await browserNoticeBoard.load()).toEqual([NOTICE])
  })

  it('読めなければ空にする', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    expect(await browserNoticeBoard.load()).toEqual([])
    fetched.mockResolvedValue(new Response('<!doctype html>'))
    expect(await browserNoticeBoard.load()).toEqual([])
    fetched.mockResolvedValue(Response.json({}, { status: 500 }))
    expect(await browserNoticeBoard.load()).toEqual([])
  })
})
