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
  /** 開け閉めできるパネルにする。閉じているときは見出しだけを出す（対局履歴、リデザイン #99） */
  collapsible?: { open: boolean; onToggle: () => void }
}

/** 盤の左右に置く記録パネル（棋譜・対局履歴）。中身が多いときはパネル内でスクロールする */
export function RecordPanel({ title, meta, children, footer, collapsible }: RecordPanelProps) {
  const headingId = useId()
  const open = collapsible ? collapsible.open : true
  return (
    <section className="record-panel" aria-labelledby={headingId} data-open={open}>
      <header className="record-panel__header">
        <h2 className="record-panel__title" id={headingId}>
          {title}
        </h2>
        <span className="record-panel__end">
          {meta && <span className="record-panel__meta">{meta}</span>}
          {collapsible && (
            <button
              type="button"
              className="record-panel__toggle"
              aria-expanded={open}
              aria-label={`${title}を${open ? '閉じる' : '開く'}`}
              onClick={collapsible.onToggle}
            >
              {open ? '閉じる' : '開く'}
            </button>
          )}
        </span>
      </header>
      {open && <div className="record-panel__body">{children}</div>}
      {open && footer && <div className="record-panel__footer">{footer}</div>}
    </section>
  )
}
