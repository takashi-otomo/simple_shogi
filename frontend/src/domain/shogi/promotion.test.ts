import { describe, it, expect } from 'vitest'
import { isInPromotionZone, canPromote, mustPromote, promote, demote } from './promotion'
import { sq } from '../../test/fixtures'
import type { Piece, PieceType, Player } from './types'

const piece = (type: PieceType, owner: Player = 'sente', promoted = false): Piece => ({
  type,
  owner,
  promoted
})

const PROMOTABLE: PieceType[] = ['rook', 'bishop', 'silver', 'knight', 'lance', 'pawn']

describe('isInPromotionZone', () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])('row %i', (row) => {
    expect(isInPromotionZone('sente', { row, col: 4 })).toBe(row <= 2)
    expect(isInPromotionZone('gote', { row, col: 4 })).toBe(row >= 6)
  })
})

describe('canPromote', () => {
  describe.each(PROMOTABLE)('%s', (type) => {
    it('先手: 移動元か移動先が敵陣なら成れる', () => {
      expect(canPromote(piece(type), sq('54'), sq('53'))).toBe(true) // 移動先のみ
      expect(canPromote(piece(type), sq('53'), sq('54'))).toBe(true) // 移動元のみ
      expect(canPromote(piece(type), sq('53'), sq('52'))).toBe(true) // 両方
      expect(canPromote(piece(type), sq('55'), sq('54'))).toBe(false) // どちらも外
    })

    it('後手: 移動元か移動先が敵陣なら成れる', () => {
      expect(canPromote(piece(type, 'gote'), sq('56'), sq('57'))).toBe(true)
      expect(canPromote(piece(type, 'gote'), sq('57'), sq('56'))).toBe(true)
      expect(canPromote(piece(type, 'gote'), sq('57'), sq('58'))).toBe(true)
      expect(canPromote(piece(type, 'gote'), sq('55'), sq('56'))).toBe(false)
    })

    it('成り駒は成れない', () => {
      expect(canPromote(piece(type, 'sente', true), sq('54'), sq('53'))).toBe(false)
    })
  })

  it.each<PieceType>(['king', 'gold'])('%s は成れない', (type) => {
    expect(canPromote(piece(type), sq('54'), sq('53'))).toBe(false)
    expect(canPromote(piece(type, 'gote'), sq('56'), sq('57'))).toBe(false)
  })

  it('自陣（相手から見た敵陣）では成れない', () => {
    expect(canPromote(piece('silver'), sq('58'), sq('57'))).toBe(false)
    expect(canPromote(piece('silver', 'gote'), sq('52'), sq('53'))).toBe(false)
  })
})

describe('mustPromote', () => {
  // [駒種, 手番, 強制成りになる row]
  const FORCED: [PieceType, Player, number[]][] = [
    ['pawn', 'sente', [0]],
    ['pawn', 'gote', [8]],
    ['lance', 'sente', [0]],
    ['lance', 'gote', [8]],
    ['knight', 'sente', [0, 1]],
    ['knight', 'gote', [7, 8]],
    ['silver', 'sente', []],
    ['silver', 'gote', []],
    ['rook', 'sente', []],
    ['bishop', 'gote', []],
    ['gold', 'sente', []],
    ['king', 'gote', []]
  ]

  it.each(FORCED)('%s（%s）', (type, owner, rows) => {
    for (let row = 0; row < 9; row++) {
      expect(mustPromote(piece(type, owner), { row, col: 4 }), `row ${row}`).toBe(
        rows.includes(row)
      )
    }
  })

  it.each<PieceType>(['pawn', 'lance', 'knight'])('成り済みの %s は対象外', (type) => {
    expect(mustPromote(piece(type, 'sente', true), { row: 0, col: 4 })).toBe(false)
    expect(mustPromote(piece(type, 'gote', true), { row: 8, col: 4 })).toBe(false)
  })
})

describe('promote', () => {
  it.each(PROMOTABLE)('%s を成り駒にし、元は変更しない', (type) => {
    const original = piece(type, 'gote')
    const result = promote(original)
    expect(result).toEqual(piece(type, 'gote', true))
    expect(result).not.toBe(original)
    expect(original.promoted).toBe(false)
  })

  it.each<PieceType>(['king', 'gold'])('%s は同じ内容のまま', (type) => {
    expect(promote(piece(type))).toEqual(piece(type))
  })

  it('成り駒はそのまま', () => {
    expect(promote(piece('pawn', 'sente', true))).toEqual(piece('pawn', 'sente', true))
  })
})

describe('demote', () => {
  it.each(PROMOTABLE)('%s の成りを戻し、元は変更しない', (type) => {
    const original = piece(type, 'gote', true)
    const result = demote(original)
    expect(result).toEqual(piece(type, 'gote'))
    expect(result).not.toBe(original)
    expect(original.promoted).toBe(true)
  })

  it('成っていない駒はそのまま', () => {
    expect(demote(piece('gold'))).toEqual(piece('gold'))
  })
})
