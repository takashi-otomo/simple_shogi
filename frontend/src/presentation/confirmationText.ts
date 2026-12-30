import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import { opponent } from '../domain/shogi/pieces'
import type { GameRecord } from '../domain/record/types'
import type { Player } from '../domain/shogi/types'
import { formatRecordDate } from './format'
import { resultParts } from './resultLabel'

/** 確認ダイアログで確定を待っている操作 */
export type Confirmation =
  | { kind: 'resign' }
  | { kind: 'reset' }
  | { kind: 'delete'; record: GameRecord }
  | { kind: 'clear' }
  /** 対局中に、別の対局か詰将棋を始める。name は移る先の遊び方 */
  | { kind: 'switch'; name: string; start: () => void }

/** 確認ダイアログの文言 */
export function confirmationText(
  confirmation: Confirmation | null,
  turn: Player,
  recordCount: number,
  handicap: Handicap | null = null,
  online = false
): { title: string; message: string; confirmLabel: string; cancelLabel?: string } {
  switch (confirmation?.kind) {
    case 'resign':
      if (online) {
        return {
          title: '投了しますか？',
          message: '投了すると、相手の勝ちで対局が終わります。結果は対局履歴に保存されます。',
          confirmLabel: '投了する',
          cancelLabel: '対局を続ける'
        }
      }
      return {
        title: `${sideTitle(turn, handicap)}が投了しますか？`,
        message: `投了すると${sideTitle(opponent(turn), handicap)}の勝ちで対局が終わり、結果が対局履歴に保存されます。`,
        confirmLabel: '投了する',
        cancelLabel: '対局を続ける'
      }
    case 'reset':
      return {
        title: '初めからやり直しますか？',
        message: 'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。',
        confirmLabel: 'やり直す'
      }
    case 'delete': {
      const { startedAt } = confirmation.record
      const { outcome, reason } = resultParts(confirmation.record)
      return {
        title: 'この対局を削除しますか？',
        message: `${formatRecordDate(startedAt)} の対局（${outcome}・${reason}）を履歴から削除します。統計も計算し直します。元に戻せません。`,
        confirmLabel: '削除する'
      }
    }
    case 'clear':
      return {
        title: '対局履歴をすべて削除しますか？',
        message: `${recordCount}局の記録と統計がすべて消えます。元に戻せません。`,
        confirmLabel: 'すべて削除する'
      }
    case 'switch':
      return {
        title: '今の対局を終了しますか？',
        message: `${online ? '相手の勝ちになり、' : ''}この対局は履歴に残りません。「${confirmation.name}」に切り替えます。`,
        confirmLabel: '終了して切り替える',
        cancelLabel: '対局に戻る'
      }
    default:
      // ダイアログは閉じているので表示されない
      return { title: '', message: '', confirmLabel: '' }
  }
}
