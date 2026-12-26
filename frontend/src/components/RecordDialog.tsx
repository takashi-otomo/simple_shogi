import type { ReactNode } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './RecordDialog.css'

export interface RecordDialogProps {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
}

/** スマホの画面で、棋譜と対局履歴を開くダイアログ（#213）。中身はページの列と同じ部品 */
export function RecordDialog({ open, title, children, onClose }: RecordDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      className="record-dialog"
      onClose={onClose}
      actions={<Button onClick={onClose}>閉じる</Button>}
    >
      <div className="record-dialog__body">{children}</div>
    </Dialog>
  )
}
