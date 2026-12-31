import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TERMS } from '../../test/fakeRooms'
import { createBrowserOnlineRooms } from './browserOnlineRooms'

const ID = 'a'.repeat(32)
const SEAT = { room: ID, seat: 'b'.repeat(32), player: 'sente' } as const

const answer = (status: number, body: unknown = {}) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(body, { status }))

describe('対局の部屋のサーバーとの窓口', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => history.replaceState(null, '', '/'))

  it('部屋を作ると、席と自分の選んだ条件・有効期限を返す', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const fetched = answer(200, SEAT)
    const rooms = createBrowserOnlineRooms()
    expect(await rooms.create(TERMS, 'random')).toEqual({
      ...SEAT,
      invites: { terms: TERMS, side: 'random', expiresAt: 86_401_000 }
    })
    expect(fetched.mock.calls[0][0]).toBe('/api/rooms')
  })

  it.each([
    [429, 'tooFast'],
    [503, 'stopped'],
    [500, 'unreachable'],
    [404, 'unreachable']
  ])('作れない理由（%i）を見分ける', async (status, problem) => {
    answer(status)
    await expect(createBrowserOnlineRooms().create(TERMS, 'sente')).rejects.toMatchObject({
      problem
    })
  })

  it('圏外のときと、サーバーの代わりに画面が返ったときは、つながらないとする', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    const rooms = createBrowserOnlineRooms()
    await expect(rooms.find(ID)).rejects.toMatchObject({ problem: 'unreachable' })
    fetched.mockResolvedValue(
      new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })
    )
    await expect(rooms.find(ID)).rejects.toMatchObject({ problem: 'unreachable' })
  })

  it('部屋がない・もう埋まっているは null で返す', async () => {
    answer(404)
    expect(await createBrowserOnlineRooms().find(ID)).toBeNull()
    answer(409)
    expect(await createBrowserOnlineRooms().join(ID)).toBeNull()
  })

  it('席を保存して読み直す。壊れた値は使わない', () => {
    const rooms = createBrowserOnlineRooms()
    rooms.saveSeat(SEAT)
    expect(rooms.loadSeat()).toEqual(SEAT)
    for (const broken of ['{', 'null', JSON.stringify({ ...SEAT, room: '../x' })]) {
      localStorage.setItem('shogi-online-seat', broken)
      expect(rooms.loadSeat()).toBeNull()
    }
    rooms.saveSeat(null)
    expect(localStorage).toHaveLength(0)
  })

  it('招待のリンクを読み取り、アドレスから消す。形の違うものは使わない', () => {
    const rooms = createBrowserOnlineRooms()
    const opened = vi.fn()
    history.replaceState(null, '', new URL(rooms.linkTo(ID)).hash)
    rooms.watchInvitation(opened)()
    expect(opened).toHaveBeenCalledWith(ID)
    expect(location.hash).toBe('')
    history.replaceState(null, '', '#room=abc')
    rooms.watchInvitation(opened)()
    expect(opened).toHaveBeenCalledTimes(1)
  })
})
