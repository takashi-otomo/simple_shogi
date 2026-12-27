import { describe, expect, it } from 'vitest'
import { CPU_CHARACTER_IDS } from '../domain/cpu/character'
import { CPU_CHARACTERS, cpuComment, cpuPlateName, profileText } from './cpuCharacters'

describe('CPU の相手の文言', () => {
  it('どの人物にも、名前と文がすべてある', () => {
    expect(Object.keys(CPU_CHARACTERS).sort()).toEqual([...CPU_CHARACTER_IDS].sort())
    for (const id of CPU_CHARACTER_IDS) {
      for (const text of Object.values(CPU_CHARACTERS[id])) expect(text).not.toBe('')
    }
    expect(CPU_CHARACTER_IDS.map((id) => CPU_CHARACTERS[id].name)).toEqual([
      'フウタ',
      'ノドカ',
      'カクロウ',
      'クルミ',
      'ナオ',
      'イアラ',
      'ギンタ',
      'フリ子',
      'シルヴィ',
      'ミミ',
      'ボーアン',
      'カナメ',
      'ヤグラ先生',
      'ダイゴ',
      'ミハル',
      'ナディデ',
      'クマ吉',
      'ムジナ'
    ])
  })

  it('一覧には、段階と、得意の戦法か好きな手を出す', () => {
    expect(profileText('yagura')).toBe('段階 7・矢倉')
    expect(profileText('fuuta')).toBe('段階 1・歩が好き')
  })

  it('対局者の欄の名前は「名前（段階N）」。人物がいなければ「CPU 段階N」', () => {
    expect(cpuPlateName({ level: 3, character: 'kumakichi' })).toBe('クマ吉（段階3）')
    expect(cpuPlateName({ level: 3, character: null })).toBe('CPU 段階3')
  })

  it('結果のひとことは、CPU から見た勝ち・負け・引き分けで変える', () => {
    const cpu = { side: 'gote', character: 'ginta' } as const
    const { win, lose, draw } = CPU_CHARACTERS.ginta
    expect(cpuComment(cpu, 'gote')).toBe(win)
    expect(cpuComment(cpu, 'sente')).toBe(lose)
    expect(cpuComment(cpu, null)).toBe(draw)
  })
})
