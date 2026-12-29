import { describe, expect, it } from 'vitest'
import { outcomeOf } from './gameUsage'

describe('outcomeOf', () => {
  const cpu = { side: 'gote', level: 1, style: null } as Parameters<typeof outcomeOf>[0]

  it('CPU との対局は、使っている人から見た勝ち負けにする', () => {
    expect(outcomeOf(cpu, 'sente')).toBe('win')
    expect(outcomeOf(cpu, 'gote')).toBe('lose')
    expect(outcomeOf(cpu, null)).toBe('draw')
  })

  it('人どうしでは決めない', () => expect(outcomeOf(null, 'sente')).toBe('none'))
})
