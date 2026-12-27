import { describe, expect, it } from 'vitest'
import { suggestNextOpponent } from './nextOpponent'
import { cpuRecord } from '../../test/records'

const win = () => cpuRecord({ level: 3 })
const loss = () => cpuRecord({ level: 3, result: 'loss' })

describe('suggestNextOpponent', () => {
  it('同じレベルに直近 2 連勝なら、次のレベルをすすめる', () => {
    expect(suggestNextOpponent([win(), win()])).toEqual({ kind: 'level', level: 4 })
    expect(suggestNextOpponent([win()])).toBeNull()
  })

  it('直近 3 連敗なら下のレベル、レベル 1 なら二枚落ちをすすめる', () => {
    expect(suggestNextOpponent([loss(), loss()])).toBeNull()
    expect(suggestNextOpponent([loss(), loss(), loss()])).toEqual({ kind: 'level', level: 2 })
    const first = () => cpuRecord({ level: 1, result: 'loss' })
    expect(suggestNextOpponent([first(), first(), first()])).toEqual({
      kind: 'handicap',
      handicap: 'two'
    })
  })

  it('ほかのレベル・駒落ち・人どうしの対局は飛ばして数える', () => {
    const others = [
      cpuRecord({ level: 5, result: 'loss' }),
      cpuRecord({ level: 3, result: 'loss', handicap: 'two' }),
      { ...loss(), cpu: undefined }
    ]
    expect(suggestNextOpponent([win(), ...others, win()])).toEqual({ kind: 'level', level: 4 })
  })

  it('引き分けで連勝も連敗も途切れる', () => {
    const draw = cpuRecord({ level: 3, result: 'draw' })
    expect(suggestNextOpponent([win(), draw, win()])).toBeNull()
    expect(suggestNextOpponent([loss(), loss(), draw, loss()])).toBeNull()
  })

  it('レベル 20 の連勝では何もすすめない', () => {
    const top = () => cpuRecord({ level: 20 })
    expect(suggestNextOpponent([top(), top()])).toBeNull()
  })

  it('いちばん新しい対局が、平手の CPU との対局でなければ何もすすめない', () => {
    const handicap = cpuRecord({ level: 3, handicap: 'two' })
    expect(suggestNextOpponent([handicap, win(), win()])).toBeNull()
    expect(suggestNextOpponent([{ ...win(), cpu: undefined }, win(), win()])).toBeNull()
    expect(suggestNextOpponent([])).toBeNull()
  })

  it('待ったの有無は問わない', () => {
    expect(suggestNextOpponent([cpuRecord({ level: 3, usedUndo: true }), win()])).toEqual({
      kind: 'level',
      level: 4
    })
  })
})
