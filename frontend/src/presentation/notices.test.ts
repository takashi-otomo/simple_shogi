import { describe, expect, it } from 'vitest'
import type { ForcedPromotionNotice } from '../application/gameSession'
import type { Player } from '../domain/shogi/types'
import { forcedPromotionMessage } from './notices'

describe('forcedPromotionMessage', () => {
  function notice(
    owner: Player,
    pieceType: ForcedPromotionNotice['pieceType'],
    notation: string
  ): ForcedPromotionNotice {
    return { kind: 'forcedPromotion', owner, pieceType, notation }
  }

  it('設計書の例文と一致する', () => {
    expect(forcedPromotionMessage(notice('sente', 'pawn', '▲９一歩成'))).toEqual({
      title: '自動で成りました',
      body: '歩は一段目では動けないため、成りを選ばずに「と」になりました（▲９一歩成）。'
    })
  })

  it.each<[Player, ForcedPromotionNotice['pieceType'], string, string]>([
    [
      'gote',
      'pawn',
      '△９九歩成',
      '歩は九段目では動けないため、成りを選ばずに「と」になりました（△９九歩成）。'
    ],
    [
      'sente',
      'lance',
      '▲１一香成',
      '香は一段目では動けないため、成りを選ばずに「成香」になりました（▲１一香成）。'
    ],
    [
      'gote',
      'lance',
      '△１九香成',
      '香は九段目では動けないため、成りを選ばずに「成香」になりました（△１九香成）。'
    ],
    [
      'sente',
      'knight',
      '▲３二桂成',
      '桂は一・二段目では動けないため、成りを選ばずに「成桂」になりました（▲３二桂成）。'
    ],
    [
      'gote',
      'knight',
      '△２八桂成',
      '桂は八・九段目では動けないため、成りを選ばずに「成桂」になりました（△２八桂成）。'
    ]
  ])('%s の %s（%s）', (owner, pieceType, notation, body) => {
    expect(forcedPromotionMessage(notice(owner, pieceType, notation))).toEqual({
      title: '自動で成りました',
      body
    })
  })
})
