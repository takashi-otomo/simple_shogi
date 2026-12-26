import { describe, expect, it } from 'vitest'
import { CPU_STYLES } from '../domain/cpu/style'
import { CPU_CHARACTERS, cpuComment, cpuPlateName } from './cpuCharacters'

describe('CPU の相手の文言', () => {
  it('戦法ごとに 1 人で、名前と文がすべてある', () => {
    expect(Object.keys(CPU_CHARACTERS).sort()).toEqual([...CPU_STYLES].sort())
    for (const style of CPU_STYLES) {
      for (const text of Object.values(CPU_CHARACTERS[style])) expect(text).not.toBe('')
    }
    expect(CPU_STYLES.map((style) => CPU_CHARACTERS[style].name)).toEqual([
      'ギンタ',
      'ヤグラ先生',
      'フリ子',
      'クマ吉'
    ])
  })

  it('対局者の欄の名前は「名前（段階N）」。戦法がなければ「CPU 段階N」', () => {
    expect(cpuPlateName({ level: 3, style: 'ibisha-anaguma' })).toBe('クマ吉（段階3）')
    expect(cpuPlateName({ level: 3, style: null })).toBe('CPU 段階3')
  })

  it('結果のひとことは、CPU から見た勝ち・負け・引き分けで変える', () => {
    const cpu = { side: 'gote', style: 'bougin' } as const
    const { win, lose, draw } = CPU_CHARACTERS.bougin
    expect(cpuComment(cpu, 'gote')).toBe(win)
    expect(cpuComment(cpu, 'sente')).toBe(lose)
    expect(cpuComment(cpu, null)).toBe(draw)
  })
})
