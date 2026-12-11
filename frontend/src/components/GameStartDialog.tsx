import { useEffect } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './GameStartDialog.css'

export interface GameStartDialogProps {
  open: boolean
  onStart: () => void
  onCancel: () => void
}

const GUIDE = [
  ['▲ 先手', '手前側。最初に指します'],
  ['△ 後手', '奥側'],
  ['時間', '持ち時間はなく、使った時間を記録します']
] as const

export function GameStartDialog({ open, onStart, onCancel }: GameStartDialogProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return
      // ボタン上の Enter はそのボタンの click に任せる（二重呼び出しを防ぎ、キャンセルを優先する）
      if (event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      onStart()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onStart])

  return (
    <Dialog
      open={open}
      title="対局を始めますか？"
      message="先手（手前側）から指します。「対局を始める」を押すと時計が動き出します。"
      onClose={onCancel}
      actions={
        <>
          <Button onClick={onCancel}>キャンセル</Button>
          <Button kind="primary" onClick={onStart}>
            対局を始める
          </Button>
        </>
      }
    >
      <dl className="game-start-guide">
        {GUIDE.map(([term, description]) => (
          <div key={term} className="game-start-guide__row">
            <dt>{term}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
