import { describe, expect, it } from 'vitest'
import { CLOCK, stateOf } from '../../test/fakeRooms'
import { receive } from './servedGame'

const START = receive(null, stateOf('sente'), 1000)!

describe('サーバーから届いた対局', () => {
  it('開き直したときは、棋譜から局面を作る', () => {
    const served = receive(null, stateOf('gote', { moves: ['7776', '3334'] }), 1000)
    expect(served?.game.kifu).toHaveLength(2)
    expect(served?.game.position.turn).toBe('sente')
    expect(served?.clock.receivedAt).toBe(1000)
  })

  it('2 人そろうまでは、対局前のまま', () => {
    expect(receive(null, stateOf('sente', { status: 'waiting' }), 0)?.game.status).toBe('idle')
  })

  it('手を順に足す。同じ手がもう一度届いても変えず、抜けていれば null', () => {
    const first = { type: 'moved', ply: 0, code: '7776', clock: CLOCK } as const
    const moved = receive(START, first, 2000)!
    expect(moved.game.kifu).toHaveLength(1)
    expect(receive(moved, first, 3000)).toBe(moved)
    expect(receive(START, { ...first, ply: 1 }, 2000)).toBeNull()
  })

  it.each([
    ['abandoned', 'sente'],
    ['timeout', 'gote'],
    ['moveLimit', null]
  ] as const)('サーバーが決めた結果（%s）で終える', (reason, winner) => {
    const ended = receive(START, { type: 'ended', ending: { reason, winner } }, 2000)!
    expect(ended.game).toMatchObject({ status: 'finished', result: { endReason: reason, winner } })
  })

  it('相手がつながらなくなった時刻を、届いた長さから出す', () => {
    const away = { type: 'presence', player: 'gote', online: false, offlineMs: 700 } as const
    const served = receive(START, away, 5000)!
    expect(served.peerOfflineSince).toBe(4300)
    const back = receive(served, { ...away, online: true, offlineMs: 0 }, 6000)
    expect(back?.peerOfflineSince).toBeNull()
    expect(receive(START, { ...away, player: 'sente' }, 5000)).toBe(START)
  })
})
