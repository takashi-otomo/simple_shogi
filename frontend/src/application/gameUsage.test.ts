import { describe, expect, it } from 'vitest'
import { outcomeOf } from './gameUsage'

const resign = (winner: 'sente' | 'gote') => ({ winner, endReason: 'resign' }) as const

describe('outcomeOf', () => {
  const cpu = { side: 'gote', level: 1, style: null } as Parameters<typeof outcomeOf>[0]

  it('CPU との対局は、使っている人から見た勝ち負けにする', () => {
    expect(outcomeOf(cpu, resign('sente'))).toBe('win')
    expect(outcomeOf(cpu, resign('gote'))).toBe('lose')
    expect(outcomeOf(cpu, { winner: null, endReason: 'repetition' })).toBe('draw')
  })

  it('人どうしでは決めない', () => expect(outcomeOf(null, resign('sente'))).toBe('none'))

  it('オンラインでは自分の側から見る。運営が終わらせた対局では決めない', () => {
    expect(outcomeOf(null, resign('gote'), 'gote')).toBe('win')
    expect(outcomeOf(null, { winner: null, endReason: 'stopped' }, 'gote')).toBe('none')
  })
})
