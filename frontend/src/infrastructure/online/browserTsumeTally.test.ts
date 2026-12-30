import { afterEach, describe, expect, it, vi } from 'vitest'
import { memoryStorage } from '../../test/memoryStorage'
import { createBrowserTsumeTally, TSUME_TALLY_STORAGE_KEY } from './browserTsumeTally'

const EMPTY = { started: [], solved: [], unaided: [] }

function setup(status = 200, storage: Storage = memoryStorage()) {
  const bodies: unknown[] = []
  const answer = { status }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)))
      if (answer.status === 0) throw new TypeError('つながらない')
      return new Response('{}', { status: answer.status })
    })
  )
  const saved = () => JSON.parse(storage.getItem(TSUME_TALLY_STORAGE_KEY)!) as object
  return { tally: createBrowserTsumeTally(storage), bodies, answer, saved, storage }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('詰将棋の人数を数えるために送るもの', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('はじめて始めた・解いた問題だけを送り、2 度目は送らない', async () => {
    const { tally, bodies, saved } = setup()
    tally.started('a')
    await settle()
    tally.started('a')
    tally.solved('a', 2, ['a'])
    await settle()
    tally.solved('a', 2, ['a'])
    await settle()
    expect(bodies).toEqual([
      { before: [], ...EMPTY, started: ['a'] },
      { before: [], ...EMPTY, solved: ['a'] }
    ])
    // ヒントなしで解き直したら、その分だけを足す
    tally.solved('a', 0, ['a'])
    await settle()
    expect(bodies[2]).toEqual({ before: ['a'], ...EMPTY, unaided: ['a'] })
    expect(saved()).toEqual({
      sent: { started: ['a'], solved: ['a'], unaided: ['a'] },
      waiting: EMPTY
    })
  })

  it('数え始める前に解いた問題も、次に解いたときにまとめて送る。ヒントなしは、いまの問題だけ', async () => {
    const { tally, bodies } = setup()
    tally.solved('c', 0, ['a', 'b', 'c'])
    await settle()
    const all = ['a', 'b', 'c']
    expect(bodies).toEqual([{ before: [], started: all, solved: all, unaided: ['c'] }])
  })

  it.each([0, 429, 503])('届かなければ（%i）残し、次の回に一緒に送る', async (status) => {
    const { tally, bodies, answer } = setup(status)
    tally.started('a')
    await settle()
    answer.status = 200
    tally.started('b')
    await settle()
    expect(bodies[1]).toMatchObject({ started: ['a', 'b'] })
    tally.started('b')
    await settle()
    expect(bodies).toHaveLength(2)
  })

  it('壊れていると断られたら、送り直さない', async () => {
    const { tally, bodies } = setup(400)
    tally.started('a')
    await settle()
    tally.started('a')
    await settle()
    expect(bodies).toHaveLength(1)
  })

  it('覚えられないブラウザーでは送らない。毎回数えてしまうため', async () => {
    const fail = () => {
      throw new Error()
    }
    const { tally, bodies } = setup(200, { getItem: fail, setItem: fail } as unknown as Storage)
    tally.solved('a', 0, ['a'])
    await settle()
    expect(bodies).toEqual([])
  })

  it('保存が壊れていても動く', async () => {
    const storage = memoryStorage()
    storage.setItem(TSUME_TALLY_STORAGE_KEY, '{"sent":{"started":"x"},"waiting":[1]}')
    const { tally, bodies } = setup(200, storage)
    tally.started('a')
    await settle()
    expect(bodies).toEqual([{ before: [], ...EMPTY, started: ['a'] }])
  })
})
