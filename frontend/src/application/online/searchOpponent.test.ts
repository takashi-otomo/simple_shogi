import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeRooms, ROOM } from '../../test/fakeRooms'
import { CLOSE } from './protocol'
import { searchOpponent } from './searchOpponent'

const SEAT = { room: ROOM, seat: 'b'.repeat(32), player: 'gote' } as const

function setup() {
  const fake = createFakeRooms()
  const on = { matched: vi.fn(), link: vi.fn(), stop: vi.fn() }
  return { fake, on, cancel: searchOpponent(fake.rooms, on) }
}

describe('相手を探す', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('つながったらすぐ合図を送り、返事が来たら接続中にする', () => {
    const { fake, on } = setup()
    fake.connect()
    expect(fake.lines[0].sent).toEqual(['ping'])
    fake.receive('pong')
    expect(on.link).toHaveBeenLastCalledWith('online')
  })

  it('見つかったら、接続が閉じるのを待たずに席を渡す', () => {
    const { fake, on } = setup()
    fake.connect()
    fake.receive({ type: 'matched', ...SEAT })
    expect(on.matched).toHaveBeenCalledExactlyOnceWith(SEAT)
    expect(fake.lines[0].closed).toBe(true)
    vi.advanceTimersByTime(60_000)
    expect(fake.lines).toHaveLength(1)
  })

  it.each([
    [CLOSE.version, 'version'],
    [CLOSE.tooMany, 'busy']
  ])('断られたら（%i）、やめて理由を伝える', (code, reason) => {
    const { fake, on } = setup()
    fake.connect()
    fake.hangUp(code)
    expect(on.stop).toHaveBeenCalledWith(reason)
  })

  it('途中で切れたら、つなぎ直して探し続ける', () => {
    const { fake, on } = setup()
    fake.connect()
    fake.receive('pong')
    fake.hangUp()
    expect(on.link).toHaveBeenLastCalledWith('lost')
    vi.advanceTimersByTime(500)
    expect(fake.lines).toHaveLength(2)
    expect(on.stop).not.toHaveBeenCalled()
  })

  it('続けてつながらなければ、やめる', () => {
    const { fake, on } = setup()
    for (let i = 0; i < 4; i++) {
      fake.hangUp()
      vi.advanceTimersByTime(5_000)
    }
    expect(on.stop).toHaveBeenCalledExactlyOnceWith('unreachable')
    expect(fake.lines).toHaveLength(4)
  })

  it('やめたら、つなぎ直さない', () => {
    const { fake, cancel } = setup()
    cancel()
    vi.advanceTimersByTime(60_000)
    expect(fake.lines).toHaveLength(1)
    expect(fake.lines[0].closed).toBe(true)
  })
})
