import { describe, expect, it } from 'vitest'
import { cell, tacticMarks } from '../targets'
import type { GuideTacticScene } from '../types'
import { GUIDE_TACTICS } from './content'
import { TACTIC_MOVES } from './sequences'
import { TEXT_MARK_EXCEPTIONS, unmarkedSquares } from './textMarks'

const scene = (title: string, body: string, highlights: GuideTacticScene['highlights']) =>
  ({ id: 't-01', ply: 1, title, body: [body], highlights, alt: 'a' }) as GuideTacticScene

describe('unmarkedSquares', () => {
  // 初手 ７六歩（'7776'）の局面
  const moves = ['7776']

  it('説明で触れたマスに駒があり、赤枠が無ければ返す', () => {
    const s = scene(
      '角の道',
      '７六に歩を突いて、８八の角の道を開きます。',
      tacticMarks([cell('７六', '先手の歩'), '歩'])
    )
    expect(unmarkedSquares(s, moves)).toEqual(['８八'])
  })

  it('駒の無いマス（動かす前のマス・空ける場所）は返さない', () => {
    const s = scene(
      '歩',
      '歩を７七から７六へ突き、７七を空けます。',
      tacticMarks([cell('７六', '先手の歩'), '歩'])
    )
    expect(unmarkedSquares(s, moves)).toEqual([])
  })

  it('見出しで触れたマスも調べる', () => {
    const s = scene(
      '８八の角',
      '角の道が開きました。',
      tacticMarks([cell('７六', '先手の歩'), '歩'])
    )
    expect(unmarkedSquares(s, moves)).toEqual(['８八'])
  })
})

describe('戦法の場面: 説明で触れた駒のあるマスには赤枠を付ける', () => {
  const scenes = GUIDE_TACTICS.flatMap((tactic) =>
    tactic.scenes.map((s) => [s.id, tactic.id, s] as const)
  )
  it.each(scenes)('%s', (id, tacticId, s) => {
    const allowed = TEXT_MARK_EXCEPTIONS[id]?.squares ?? []
    expect(
      unmarkedSquares(s, TACTIC_MOVES[tacticId]).filter((sq) => !allowed.includes(sq))
    ).toEqual([])
  })

  it('例外には理由が書いてあり、使われている', () => {
    for (const [id, { squares, reason }] of Object.entries(TEXT_MARK_EXCEPTIONS)) {
      expect(reason.trim(), id).not.toBe('')
      const found = scenes.find(([sid]) => sid === id)
      expect(found, id).toBeDefined()
      const [, tacticId, s] = found!
      expect(unmarkedSquares(s, TACTIC_MOVES[tacticId]), id).toEqual(
        expect.arrayContaining(squares)
      )
    }
  })
})
