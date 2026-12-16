import { formatClock, formatDuration } from '../domain/format'
import { kingChar, opponent, playerName } from '../domain/pieces'
import type { EndReason, Player } from '../domain/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './GameResultDialog.css'

export interface GameResultDialogProps {
  open: boolean
  /** 引き分け（千日手）のときは null */
  winner: Player | null
  endReason: EndReason
  totalMoves: number
  elapsedSeconds: number
  senteSeconds: number
  goteSeconds: number
  onViewBoard: () => void
  onNewGame: () => void
}

/** 終局の理由を説明する文 */
function causeText(winner: Player | null, endReason: EndReason): string {
  if (winner === null) return '同じ局面が4回現れたため、千日手で引き分けになりました。'
  const loser = playerName(opponent(winner))
  if (endReason === 'resign') return `${loser}が投了しました。`
  if (endReason === 'perpetualCheck') {
    return `${loser}が連続王手の千日手を指したため、反則負けになりました。`
  }
  return `${loser}の${kingChar(opponent(winner))}が詰みました。`
}

export function GameResultDialog({
  open,
  winner,
  endReason,
  totalMoves,
  elapsedSeconds,
  senteSeconds,
  goteSeconds,
  onViewBoard,
  onNewGame
}: GameResultDialogProps) {
  const title = winner === null ? '引き分け' : `${playerName(winner)}の勝ち`
  const cause = causeText(winner, endReason)
  const stats = [
    [`${totalMoves}手`, '手数'],
    [formatDuration(elapsedSeconds), '対局時間'],
    [formatClock(senteSeconds), '先手の使用時間'],
    [formatClock(goteSeconds), '後手の使用時間']
  ]

  return (
    <Dialog
      open={open}
      title={title}
      message={`${cause}結果を対局履歴に保存しました。`}
      className="game-result-dialog"
      onClose={onViewBoard}
      actions={
        <>
          <Button onClick={onViewBoard}>盤面を見る</Button>
          <Button kind="primary" onClick={onNewGame}>
            新しい対局を始める
          </Button>
        </>
      }
    >
      <ul className="game-result-stats">
        {stats.map(([value, label]) => (
          <li key={label}>
            <span className="game-result-stats__value">{value}</span>
            <span className="game-result-stats__label">{label}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
