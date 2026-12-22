import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../domain/record/types'
import { confirmationText } from './confirmationText'

const record: GameRecord = {
  id: 'game_1',
  startedAt: new Date(2026, 11, 10, 21, 5).toISOString(),
  endedAt: new Date(2026, 11, 10, 21, 15).toISOString(),
  winner: 'sente',
  endReason: 'checkmate',
  totalMoves: 80,
  elapsedSeconds: 600,
  senteSeconds: 300,
  goteSeconds: 300
}

describe('confirmationText', () => {
  it.each([
    ['sente', '先手が投了しますか？', '投了すると後手の勝ちで'],
    ['gote', '後手が投了しますか？', '投了すると先手の勝ちで']
  ] as const)('投了（%sの番）', (turn, title, start) => {
    expect(confirmationText({ kind: 'resign' }, turn, 0)).toEqual({
      title,
      message: `${start}対局が終わり、結果が対局履歴に保存されます。`,
      confirmLabel: '投了する',
      cancelLabel: '対局を続ける'
    })
  })

  it('初めからやり直す', () => {
    expect(confirmationText({ kind: 'reset' }, 'sente', 0)).toEqual({
      title: '初めからやり直しますか？',
      message: 'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。',
      confirmLabel: 'やり直す'
    })
  })

  it('対局を 1 件削除する', () => {
    expect(confirmationText({ kind: 'delete', record }, 'sente', 3)).toEqual({
      title: 'この対局を削除しますか？',
      message:
        '12月10日 21:05 の対局（先手の勝ち・詰み）を履歴から削除します。統計も計算し直します。元に戻せません。',
      confirmLabel: '削除する'
    })
  })

  it('対局履歴をすべて削除する', () => {
    expect(confirmationText({ kind: 'clear' }, 'sente', 12)).toEqual({
      title: '対局履歴をすべて削除しますか？',
      message: '12局の記録と統計がすべて消えます。元に戻せません。',
      confirmLabel: 'すべて削除する'
    })
  })

  it('確認を待っていなければ空', () => {
    expect(confirmationText(null, 'sente', 0)).toEqual({
      title: '',
      message: '',
      confirmLabel: ''
    })
  })
})
