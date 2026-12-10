import { useId, type ReactNode } from 'react'
import './KifuPanel.css'

type KifuPanelTab = 'kifu' | 'history'

export interface KifuPanelProps {
  tab: KifuPanelTab
  onTabChange: (tab: KifuPanelTab) => void
  kifu: ReactNode
  history: ReactNode
}

const TABS: { value: KifuPanelTab; label: string }[] = [
  { value: 'kifu', label: '棋譜' },
  { value: 'history', label: '対局履歴' }
]

export function KifuPanel({ tab, onTabChange, kifu, history }: KifuPanelProps) {
  const id = useId()
  const panelId = `${id}-panel`

  return (
    <section className="kifu-panel">
      <div className="kifu-panel__tabs" role="tablist" aria-label="記録">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            id={`${id}-${value}`}
            className="kifu-panel__tab"
            type="button"
            role="tab"
            aria-selected={tab === value}
            aria-controls={tab === value ? panelId : undefined}
            onClick={() => onTabChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="kifu-panel__body"
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
      >
        {tab === 'kifu' ? kifu : history}
      </div>
    </section>
  )
}
