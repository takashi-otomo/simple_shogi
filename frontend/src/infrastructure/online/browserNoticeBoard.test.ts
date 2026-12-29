import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTHING_HIDDEN } from '../../domain/cpu/cast'
import { browserNoticeBoard } from './browserNoticeBoard'

const NOTICE = { id: 'a', text: '新しいストーリーを足しました。', important: false }
const HIDDEN = { stories: ['girls-school'], members: ['komorebi/ginta'] }

const answer = (body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body))

describe('運営が決めたことを読む', () => {
  beforeEach(() => localStorage.clear())

  it('形の正しいものだけを返す', async () => {
    answer({
      notices: [NOTICE, { id: 1 }, null],
      closed: { match: true, invite: 'yes' },
      hidden: { stories: ['girls-school', 1], members: ['komorebi/ginta'] }
    })
    expect(await browserNoticeBoard.load()).toEqual({
      notices: [NOTICE],
      closed: { match: true, invite: false },
      hidden: HIDDEN
    })
  })

  it('お知らせしか返さない版のサーバーなら、何も閉じず、何も外さない', async () => {
    answer({ notices: [] })
    expect(await browserNoticeBoard.load()).toEqual({
      notices: [],
      closed: { match: false, invite: false },
      hidden: NOTHING_HIDDEN
    })
  })

  it('読めなければ null。外したものは、前に読んだ内容を覚えている', async () => {
    expect(browserNoticeBoard.lastHidden()).toEqual(NOTHING_HIDDEN)
    answer({ notices: [], hidden: HIDDEN })
    await browserNoticeBoard.load()
    const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    expect(await browserNoticeBoard.load()).toBeNull()
    fetched.mockResolvedValue(new Response('<!doctype html>'))
    expect(await browserNoticeBoard.load()).toBeNull()
    fetched.mockResolvedValue(Response.json({}, { status: 500 }))
    expect(await browserNoticeBoard.load()).toBeNull()
    expect(browserNoticeBoard.lastHidden()).toEqual(HIDDEN)
  })

  it('覚えた内容が壊れていたら、何も外さない', () => {
    localStorage.setItem('shogi-hidden-cast', '{')
    expect(browserNoticeBoard.lastHidden()).toEqual(NOTHING_HIDDEN)
  })
})
