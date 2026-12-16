import { describe, expect, it } from 'vitest'
import { readScenario } from './scenarioFromUrl'
import { TACTIC_MOVES } from './tactics/sequences'

// 指し手の列の長さ + 1（列を超える手数）
const beyond = TACTIC_MOVES.bougin.length + 1

describe('readScenario', () => {
  it('?scenario=<名前> を読む', () => {
    expect(readScenario('?scenario=check', true)).toBe('check')
    expect(readScenario('?a=1&scenario=forced-promotion', true)).toBe('forced-promotion')
  })

  it('無効なときは null', () => {
    expect(readScenario('?scenario=check', false)).toBeNull()
  })

  it.each(['', '?scenario=', '?scenario=unknown', '?scenario=toString', '?scenario=__proto__'])(
    '指定がないか不明な名前（%s）は null',
    (search) => {
      expect(readScenario(search, true)).toBeNull()
    }
  )
})

describe('readScenario: 戦法の局面', () => {
  it('?scenario=tactic:<id>:<ply> を読む', () => {
    expect(readScenario('?scenario=tactic:bougin:7', true)).toBe('tactic:bougin:7')
    expect(readScenario('?scenario=tactic%3Abougin%3A3', true)).toBe('tactic:bougin:3')
  })

  it('0 手目（初期配置。戦法の動画の開始の局面）も読む', () => {
    expect(readScenario('?scenario=tactic:bougin:0', true)).toBe('tactic:bougin:0')
  })

  it.each([
    '?scenario=tactic:bougin:-1',
    `?scenario=tactic:bougin:${beyond}`,
    '?scenario=tactic:bougin:abc',
    '?scenario=tactic:unknown:1'
  ])('不正な戦法の局面（%s）は null', (search) => {
    expect(readScenario(search, true)).toBeNull()
  })
})
