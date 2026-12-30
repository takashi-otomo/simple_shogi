import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeRooms, ROOM, stateOf } from '../../test/fakeRooms'
import { CLOSE, PROTOCOL_VERSION } from './protocol'
import { connectRoom } from './roomConnection'

const SEAT = { room: ROOM, seat: 'b'.repeat(32) }

function setup() {
  const fake = createFakeRooms()
  const on = { message: vi.fn(), link: vi.fn(), stop: vi.fn() }
  const connection = connectRoom(fake.rooms, SEAT, on)
  return { fake, on, connection }
}

describe('部屋への接続', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('つながったら席の合言葉を送り、いまの局面が届いたら接続中にする', () => {
    const { fake, on, connection } = setup()
    expect(connection.send({ type: 'resign' })).toBe(false)
    fake.connect()
    expect(fake.sent()).toEqual([{ type: 'hello', version: PROTOCOL_VERSION, seat: SEAT.seat }])
    fake.receive(stateOf('sente'))
    expect(on.link).toHaveBeenLastCalledWith('online')
    expect(on.message).toHaveBeenCalledTimes(1)
    expect(connection.send({ type: 'resign' })).toBe(true)
  })

  it('合図の返事が 3 秒来なければ不安定、10 秒来なければ切れたとみなしてつなぎ直す', () => {
    const { fake, on } = setup()
    fake.connect()
    fake.receive(stateOf('sente'))
    vi.advanceTimersByTime(10_000)
    expect(fake.lines[0].sent.at(-1)).toBe('ping')
    vi.advanceTimersByTime(3_000)
    expect(on.link).toHaveBeenLastCalledWith('unstable')
    fake.receive('pong')
    expect(on.link).toHaveBeenLastCalledWith('online')

    vi.advanceTimersByTime(20_000)
    expect(on.link).toHaveBeenLastCalledWith('lost')
    expect(fake.lines[0].closed).toBe(true)
    vi.advanceTimersByTime(500)
    expect(fake.lines).toHaveLength(2)
    fake.connect()
    fake.receive(stateOf('sente'))
    expect(on.link).toHaveBeenLastCalledWith('online')
  })

  it('圏外になったらすぐに切れたとし、戻ったら待たずにつなぎ直す', () => {
    const { fake, on } = setup()
    fake.connect()
    fake.receive(stateOf('sente'))
    fake.network(false)
    expect(on.link).toHaveBeenLastCalledWith('lost')
    fake.network(true)
    expect(fake.lines).toHaveLength(2)
  })

  it('切れた接続から遅れて届いた通知は使わない', () => {
    const { fake, on } = setup()
    fake.connect()
    fake.receive(stateOf('sente'))
    fake.hangUp()
    fake.lines[0].handlers.onText(JSON.stringify(stateOf('sente')))
    expect(on.message).toHaveBeenCalledTimes(1)
  })

  it.each([
    [CLOSE.replaced, 'replaced'],
    [CLOSE.version, 'version'],
    [CLOSE.wrongSeat, 'gone'],
    [CLOSE.gone, 'gone']
  ])('戻れない理由（%i）で切られたら、つなぎ直さない', (code, reason) => {
    const { fake, on } = setup()
    fake.hangUp(code)
    expect(on.stop).toHaveBeenCalledWith(reason)
    vi.advanceTimersByTime(60_000)
    expect(fake.lines).toHaveLength(1)
  })

  it('つながらないまま続いたら部屋があるかを確かめ、なければやめる', async () => {
    const { fake, on } = setup()
    fake.rooms.find = async () => null
    for (let i = 0; i < 3; i++) {
      fake.hangUp()
      await vi.advanceTimersByTimeAsync(i < 2 ? 5_000 : 0)
    }
    expect(on.stop).toHaveBeenCalledWith('gone')
  })

  it('閉じた後は、何も起こさない', () => {
    const { fake, on, connection } = setup()
    connection.close()
    vi.advanceTimersByTime(60_000)
    expect(fake.lines).toHaveLength(1)
    expect(on.link).not.toHaveBeenCalled()
  })
})
