import { describe, expect, it } from 'vitest'
import { readScenario } from './scenarioFromUrl'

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
