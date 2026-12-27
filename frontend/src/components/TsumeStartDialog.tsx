import type { TsumeSolve } from '../domain/tsume/bestTimes'
import type { TsumeProblem } from '../domain/tsume/types'
import { tsumeBestText, tsumeLevelText } from '../presentation/tsumeText'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './TsumeStartDialog.css'

export interface TsumeStartDialogProps {
  /** 「1手詰 第1問」のような見出し */
  title: string
  problem: TsumeProblem
  /** 最短の記録。まだ解いていなければ undefined */
  best: TsumeSolve | undefined
  onStart: () => void
  onCancel: () => void
}

/** 詰将棋の開始のダイアログ（デザイン 24h）。「始める」を押した時から時間を計る */
export function TsumeStartDialog({
  title,
  problem,
  best,
  onStart,
  onCancel
}: TsumeStartDialogProps) {
  const { stars, name, guide } = tsumeLevelText(problem.level)
  return (
    <Dialog
      open
      title={title}
      className="tsume-start-dialog"
      message="「始める」を押すと盤に駒が並び、時間を計り始めます。"
      onClose={onCancel}
      actions={
        <>
          <Button onClick={onCancel}>キャンセル</Button>
          <Button kind="primary" onClick={onStart}>
            始める
          </Button>
        </>
      }
    >
      <dl className="tsume-start">
        <div>
          <dt>難易度</dt>
          <dd>
            {/* 星は飾り。読み上げでは段階の名前で伝える */}
            <span className="tsume-start__stars" aria-hidden="true">
              {stars}
            </span>{' '}
            {name}
          </dd>
        </div>
        <div>
          <dt>目安</dt>
          <dd>{guide}</dd>
        </div>
        <div>
          <dt>最短</dt>
          <dd>{tsumeBestText(problem, best)}</dd>
        </div>
      </dl>
    </Dialog>
  )
}
