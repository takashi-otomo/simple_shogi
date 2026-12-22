import { describe, expect, it } from 'vitest'
import { handPieceChar, pieceChar, promotedName } from '../../src/domain/shogi/pieces'
import {
  PIECE_READINGS,
  readingFrames,
  readingProblem,
  squareFrames,
  termFrames,
  toPhonetic,
  toPlainKana
} from './readings'

describe('PIECE_READINGS（駒の読みの表）', () => {
  it('アプリが使う駒の名前（成り駒・1 字の成り駒を含む）がすべて載っている', () => {
    const names = new Set<string>()
    for (const type of ['rook', 'bishop', 'gold', 'silver', 'knight', 'lance', 'pawn'] as const) {
      names.add(handPieceChar(type))
    }
    for (const type of ['rook', 'bishop', 'silver', 'knight', 'lance', 'pawn'] as const) {
      names.add(promotedName(type))
      names.add(pieceChar({ type, owner: 'sente', promoted: true }))
    }
    names.add(pieceChar({ type: 'king', owner: 'sente', promoted: false }))
    names.add('玉')
    // 「全」（1 字の成銀）はガイドの文で使わない（下のテストと pronunciation.test.ts）
    names.delete('全')
    const terms = PIECE_READINGS.map(([term]) => term)
    for (const name of names) expect(terms, name).toContain(name)
  })

  it('1 字の成銀「全」は読みの辞書で置き換えられない（「安全」が崩れる）ので、エンジンでは確かめない', () => {
    expect(PIECE_READINGS.map(([term]) => term)).not.toContain('全')
  })

  it('期待する読みはカタカナだけ', () => {
    for (const [term, kana] of PIECE_READINGS) expect(kana, term).toMatch(/^[ァ-ヶー]+$/)
  })
})

describe('toPlainKana（エンジンの読みから記号を除く）', () => {
  it('アクセント・句の区切り・無声化・読点を除く', () => {
    expect(toPlainKana("ギ'ンオ/ニ'イゴエ/ススメマ'_ス")).toBe('ギンオニイゴエススメマス')
    expect(toPlainKana('ア、イ')).toBe('アイ')
  })
})

describe('readingFrames と readingProblem', () => {
  it('駒の名前を 2 通りの文に置き、期待する読みを作る', () => {
    expect(readingFrames('歩', 'フ')).toEqual([
      { text: '歩を動かします。', expected: 'フオウゴカシマス' },
      { text: '２六の先手の歩です。', expected: 'ニイロクノセンテノフデス' }
    ])
  })

  it('伸ばす音の書き方の違い（オウ／オオ、ケイ／ケエ）は同じとみなす', () => {
    expect(toPhonetic('オウショウ')).toBe('オオショオ')
    expect(toPhonetic('ケイマ')).toBe('ケエマ')
    expect(toPhonetic('リュウ')).toBe('リュウ')
    expect(toPhonetic('ニイロク')).toBe('ニイロク')
    const frame = { text: '王を動かします。', expected: 'オウオウゴカシマス' }
    expect(readingProblem(frame, "オ'オオ/ウゴカシマ'_ス")).toBeNull()
  })

  it('エンジンの読みが期待どおりなら問題なし、違えば理由を返す', () => {
    const frame = { text: '歩を動かします。', expected: 'フオウゴカシマス' }
    expect(readingProblem(frame, "フ'オ/ウゴカシマ'_ス")).toBeNull()
    expect(readingProblem(frame, "ホ'オ/ウゴカシマ'_ス")).toBe(
      '「歩を動かします。」の読みが違います（期待: フオウゴカシマス、エンジン: ホオウゴカシマス）'
    )
  })
})

describe('squareFrames（81 マスの読み）', () => {
  it('81 マスを「<マス>の歩です。」に置き、筋の 1 音の数字を伸ばした読みを期待する', () => {
    const frames = squareFrames()
    expect(frames).toHaveLength(81)
    expect(frames).toContainEqual({ text: '２五の歩です。', expected: 'ニイゴノフデス' })
    expect(frames).toContainEqual({ text: '７六の歩です。', expected: 'ナナロクノフデス' })
    expect(frames).toContainEqual({ text: '５五の歩です。', expected: 'ゴオゴノフデス' })
  })
})

describe('termFrames（数字を含む言い回し）', () => {
  it('筋の 9 つと、数え方の言い回しを「<言い回し>です。」に置く', () => {
    const frames = termFrames()
    expect(frames).toContainEqual({ text: '２筋です。', expected: 'ニスジデス' })
    expect(frames).toContainEqual({ text: '８筋です。', expected: 'ハチスジデス' })
    expect(frames).toContainEqual({ text: '1 手です。', expected: 'イッテデス' })
    expect(frames.filter((f) => f.text.includes('筋'))).toHaveLength(9)
  })
})
