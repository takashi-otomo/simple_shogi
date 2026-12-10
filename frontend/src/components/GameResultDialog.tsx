import { formatClock, formatDuration } from '../domain/format'
import { opponent, playerName } from '../domain/pieces'
import type { EndReason, Player } from '../domain/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './GameResultDialog.css'

export interface GameResultDialogProps {
  open: boolean
  winner: Player
  endReason: EndReason
  totalMoves: number
  elapsedSeconds: number
  senteSeconds: number
  goteSeconds: number
  onViewBoard: () => void
  onNewGame: () => void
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
  const loser = playerName(opponent(winner))
  const cause = endReason === 'resign' ? `${loser}が投了しました。` : `${loser}の王が詰みました。`
  const stats = [
    [`${totalMoves}手`, '手数'],
    [formatDuration(elapsedSeconds), '対局時間'],
    [formatClock(senteSeconds), '先手の使用時間'],
    [formatClock(goteSeconds), '後手の使用時間']
  ]

  return (
    <Dialog
      open={open}
      title={`${playerName(winner)}の勝ち`}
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
