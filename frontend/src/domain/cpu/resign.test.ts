import { describe, expect, it } from 'vitest'
import { makePosition } from '../../test/fixtures'
import { createGame } from '../game/game'
import { TSUME_PROBLEMS } from '../tsume/problems'
import { tsumePosition } from '../tsume/tsume'
import { applyCommand, listLegalMoves } from './legalMoves'
import { findMate } from './mate'
import { isHopeless } from './resign'

const LIMITS = { plies: 1, maxNodes: 1_000 }
const hopeless = (position: Parameters<typeof isHopeless>[0], limits = LIMITS) =>
  isHopeless(position, listLegalMoves(position)[0], limits)

/** 後手の番。▲１二金 で詰まされるが、王手はかかっていない */
const brinkmate = (goteHand = {}) => {
  const rows = Array.from({ length: 9 }, () => '・ ・ ・ ・ ・ ・ ・ ・ ・')
  rows[0] = '・ ・ ・ ・ ・ ・ ・ ・ v王'
  rows[1] = '・ ・ ・ ・ ・ ・ ^金 ・ ・'
  rows[2] = 'v歩 v歩 ・ ・ ・ ・ ・ ・ ・'
  rows[3] = '・ ・ ・ ・ ・ ・ ・ ^桂 ・'
  rows[8] = '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  return makePosition({ rows, turn: 'gote', senteHand: { gold: 1 }, goteHand })
}

describe('isHopeless', () => {
  it('王手がかかっていなくても、どの手でも詰まされるなら受けなし', () => {
    expect(hopeless(brinkmate())).toBe(true)
  })

  it('受ける手が 1 つでもあれば、受けなしではない', () => {
    expect(hopeless(brinkmate({ gold: 1 }))).toBe(false)
  })

  it('始めの局面は受けなしではない', () => {
    expect(hopeless(createGame().position)).toBe(false)
  })

  it('王手をかけられた後も、残りの手数の中で詰むなら受けなし。手数が足りなければ違う', () => {
    const problem = TSUME_PROBLEMS.find(({ solution }) => solution.length === 5)!
    const start = tsumePosition(problem)
    const mate = findMate(start, { plies: 5, maxNodes: 100_000 })
    if (mate.kind !== 'mate') throw new Error('詰むはず')
    const position = applyCommand(start, mate.line[0])
    expect(hopeless(position, { plies: 3, maxNodes: 100_000 })).toBe(true)
    expect(isHopeless(position, mate.line[1], LIMITS)).toBe(false)
  })

  it('調べる量や時間が足りなければ、受けなしとは決めない', () => {
    expect(hopeless(brinkmate(), { plies: 1, maxNodes: 0 })).toBe(false)
    const position = brinkmate()
    const limits = { ...LIMITS, isTimeUp: () => true }
    expect(isHopeless(position, listLegalMoves(position)[0], limits)).toBe(false)
  })
})
