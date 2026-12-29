import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SIGNING, signedBytes, type SignedKind } from '../../application/online/signedText'
import type { StoryWinReport } from '../../application/online/storyProof'
import { openStoryReferee } from './browserStoryReferee'

const REPORT: StoryWinReport = { moves: ['7776'], stops: [], longer: [] }
const TICKET = { ticket: 'ticket-1', seed: 'seed', style: null }
const ASK = { story: 'komorebi', character: 'fuuta', cpuSide: 'gote' } as const

let keys: CryptoKeyPair
let publicKey: string

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

async function sign(value: unknown, kind: SignedKind = 'proof'): Promise<string> {
  const body = toText(new TextEncoder().encode(JSON.stringify(value)))
  const mac = await crypto.subtle.sign(SIGNING, keys.privateKey, signedBytes(kind, body))
  return `${body}.${toText(new Uint8Array(mac))}`
}
const proofOf = (...beaten: string[]) => sign({ story: 'komorebi', beaten })
const saveProof = (text: string) =>
  localStorage.setItem('shogi_story_proofs_v1', JSON.stringify({ komorebi: text }))

const fetching = vi.fn<typeof fetch>()
const answer =
  (status: number, body: unknown = {}) =>
  async () =>
    Response.json(body, { status })
const sent = (call: number) => JSON.parse(String(fetching.mock.calls[call][1]?.body))

describe('ストーリーの勝ちを確かめるサーバー', () => {
  beforeAll(async () => {
    keys = await crypto.subtle.generateKey(SIGNING, true, ['sign', 'verify'])
    const { x, y } = await crypto.subtle.exportKey('jwk', keys.publicKey)
    publicKey = `${x}.${y}`
  })
  beforeEach(() => {
    localStorage.clear()
    fetching.mockReset()
    vi.stubGlobal('fetch', fetching)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('署名の正しい進みだけを使う。書き換え・別の種類・別のストーリーは無視する', async () => {
    const good = await proofOf('fuuta')
    const [, mac] = good.split('.')
    const forged = `${toText(new TextEncoder().encode('{"story":"komorebi","beaten":["fuuta","nodoka"]}'))}.${mac}`
    const others = [
      forged,
      await sign({ story: 'komorebi', beaten: ['fuuta'] }, 'ticket'),
      await sign({ story: 'girls-school', beaten: ['fuuta'] }),
      'a.b',
      '%'
    ]
    saveProof(good)
    expect((await openStoryReferee(publicKey)).storyProgress.load()).toEqual({
      komorebi: ['fuuta']
    })
    for (const text of others) {
      saveProof(text)
      expect((await openStoryReferee(publicKey)).storyProgress.load()).toEqual({})
    }
  })

  it('券をもらうとき、いまの進みの証明を付ける', async () => {
    const proof = await proofOf('fuuta')
    saveProof(proof)
    const { referee } = await openStoryReferee(publicKey)
    fetching.mockImplementation(answer(200, TICKET))
    await expect(referee.begin(ASK)).resolves.toEqual(TICKET)
    expect(sent(0)).toEqual({ ...ASK, cpu: expect.any(Number), proof })
  })

  it.each([
    [409, 'outdated'],
    [429, 'tooFast'],
    [503, 'stopped'],
    [500, 'unreachable']
  ])('券をもらえなければ、理由を付けて失敗する（%i）', async (status, problem) => {
    const { referee } = await openStoryReferee(publicKey)
    fetching.mockImplementation(answer(status))
    await expect(referee.begin(ASK)).rejects.toMatchObject({ problem })
  })

  it('認められた勝ちは、開き直しても残る', async () => {
    const { referee, storyProgress } = await openStoryReferee(publicKey)
    fetching.mockImplementation(answer(200, { proof: await proofOf('fuuta') }))
    await expect(referee.claim('komorebi', TICKET, REPORT)).resolves.toBe('accepted')
    expect(storyProgress.load()).toEqual({ komorebi: ['fuuta'] })
    expect((await openStoryReferee(publicKey)).storyProgress.load()).toEqual({
      komorebi: ['fuuta']
    })
  })

  it.each([422, 400])('断られた勝ち（%i）は、送り直さない', async (status) => {
    const { referee, storyProgress } = await openStoryReferee(publicKey)
    fetching.mockImplementation(answer(status))
    await expect(referee.claim('komorebi', TICKET, REPORT)).resolves.toBe('rejected')
    expect(storyProgress.load()).toEqual({})
    referee.watch(() => {})()
    expect(fetching).toHaveBeenCalledTimes(1)
  })

  it('つながらなければ残しておき、つながったら送って知らせる', async () => {
    const first = await openStoryReferee(publicKey)
    fetching.mockRejectedValue(new TypeError('offline'))
    await expect(first.referee.claim('komorebi', TICKET, REPORT)).resolves.toBe('waiting')

    // 閉じて開き直しても、まだつながらない
    const { referee, storyProgress } = await openStoryReferee(publicKey)
    const onChange = vi.fn()
    const stop = referee.watch(onChange)
    await vi.waitFor(() => expect(fetching).toHaveBeenCalledTimes(2))
    expect(onChange).not.toHaveBeenCalled()

    fetching.mockImplementation(answer(200, { proof: await proofOf('fuuta') }))
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    expect(storyProgress.load()).toEqual({ komorebi: ['fuuta'] })
    expect(sent(2)).toMatchObject({ ticket: 'ticket-1', proof: null, moves: ['7776'] })
    stop()
  })

  it('進行を消すと、証明と、送れていない勝ちも消える', async () => {
    saveProof(await proofOf('fuuta'))
    const { referee, storyProgress } = await openStoryReferee(publicKey)
    fetching.mockRejectedValue(new TypeError('offline'))
    await referee.claim('komorebi', TICKET, REPORT)
    storyProgress.save({ komorebi: [] })
    expect(storyProgress.load()).toEqual({ komorebi: [] })
    const reopened = await openStoryReferee(publicKey)
    expect(reopened.storyProgress.load()).toEqual({})
    reopened.referee.watch(() => {})()
    expect(fetching).toHaveBeenCalledTimes(1)
  })

  it('書き加えただけの進みは、保存しない', async () => {
    const { storyProgress } = await openStoryReferee(publicKey)
    storyProgress.save({ komorebi: ['fuuta'] })
    expect(storyProgress.load()).toEqual({})
  })
})
