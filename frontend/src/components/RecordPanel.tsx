import { useId, type ReactNode } from 'react'
import './RecordPanel.css'

export interface RecordPanelProps {
  /** 見出し（region のアクセシブル名にもなる） */
  title: string
  /** 見出しの右に添える補足（例: 「6手」） */
  meta?: string
  children: ReactNode
  /** パネルの下端に固定して置く操作（例: 棋譜の書き出し） */
  footer?: ReactNode
}

/** 盤の左右に置く記録パネル（棋譜・対局履歴）。中身が多いときはパネル内でスクロールする */
export function RecordPanel({ title, meta, children, footer }: RecordPanelProps) {
  const headingId = useId()
  return (
    <section className="record-panel" aria-labelledby={headingId}>
      <header className="record-panel__header">
        <h2 className="record-panel__title" id={headingId}>
          {title}
        </h2>
        {meta && <span className="record-panel__meta">{meta}</span>}
      </header>
      <div className="record-panel__body">{children}</div>
      {footer && <div className="record-panel__footer">{footer}</div>}
    </section>
  )
}
