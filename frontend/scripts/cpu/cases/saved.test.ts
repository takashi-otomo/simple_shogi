import { describe, expect, it } from 'vitest'
import { playCase } from './playCase'
import { parseSaved } from './saved'

describe('parseSaved', () => {
  const saved = { outcomes: playCase({ a: 1, b: 1 }, 1, 1), ms: 10 }
  const text = JSON.stringify(saved)

  it('保存した結果を読む', () => expect(parseSaved(text, 2)).toEqual(saved))

  it.each([
    ['空', ''],
    ['書きかけ', text.slice(0, 40)],
    ['別の形', 'null'],
    ['時間がない', JSON.stringify({ outcomes: saved.outcomes })]
  ])('%sのファイルは null', (_, broken) => expect(parseSaved(broken, 2)).toBeNull())

  it('局数が違えば null', () => expect(parseSaved(text, 4)).toBeNull())
})
