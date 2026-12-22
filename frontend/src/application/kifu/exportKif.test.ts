import { describe, expect, it } from 'vitest'
import { createGame, playMove, resign, startGame } from '../../domain/game/game'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import type { GameRecord } from '../../domain/record/types'
import { exportGameKif, exportRecordKif } from './exportKif'

const startedAt = new Date(2026, 11, 22, 10, 0, 0)
const now = new Date(2026, 11, 22, 11, 30, 0)
const players = { sente: 'あ', gote: '' }

function played() {
  const result = playMove(startGame(createGame()), parseMoveCode('7776'))
  if (!result.ok) throw new Error(result.reason)
  return result.game
}
const body = ['手数----指手---------消費時間--', '   1 ７六歩(77)']

describe('exportGameKif', () => {
  it('対局中の棋譜を KIF にする。名前が空なら「後手」とする', () => {
    const file = exportGameKif({ game: played(), startedAt, players }, now)
    expect(file.fileName).toBe('shogi_20261222_1000.kifu')
    expect(file.text.split('\n')).toEqual([
      '# ---- シンプル将棋 棋譜ファイル ----',
      '開始日時：2026/12/22 10:00:00',
      '手合割：平手',
      '先手：あ',
      '後手：後手',
      ...body
    ])
  })

  it('終局していれば結果を足す', () => {
    const file = exportGameKif({ game: resign(played()), startedAt, players }, now)
    expect(file.text.split('\n').slice(-2)).toEqual(['   2 投了', 'まで1手で先手の勝ち'])
  })
})

describe('exportRecordKif', () => {
  const record: GameRecord = {
    id: 'game_1',
    startedAt: startedAt.toISOString(),
    endedAt: now.toISOString(),
    winner: 'sente',
    endReason: 'resign',
    totalMoves: 1,
    elapsedSeconds: 5400,
    senteSeconds: 1,
    goteSeconds: 2,
    moves: ['7776'],
    players
  }

  it('保存した記録を、終了日時と結果も入れて KIF にする', () => {
    const file = exportRecordKif(record, now)
    expect(file.fileName).toBe('shogi_20261222_1000.kifu')
    expect(file.text.split('\n')).toEqual([
      '# ---- シンプル将棋 棋譜ファイル ----',
      '開始日時：2026/12/22 10:00:00',
      '終了日時：2026/12/22 11:30:00',
      '手合割：平手',
      '先手：あ',
      '後手：後手',
      ...body,
      '   2 投了',
      'まで1手で先手の勝ち'
    ])
  })

  it('名前のない記録は「先手」「後手」、開始日時を読めなければ渡した時刻のファイル名にする', () => {
    const file = exportRecordKif({ ...record, players: undefined, startedAt: '' }, now)
    expect(file.fileName).toBe('shogi_20261222_1130.kifu')
    expect(file.text).toContain('先手：先手\n後手：後手')
  })
})
