import './TurnIndicator.css'

export interface TurnIndicatorProps {
  state: 'idle' | 'turn' | 'check' | 'finished'
  label: string
  detail: string | null
}

export function TurnIndicator({ state, label, detail }: TurnIndicatorProps) {
  return (
    <div className="turn-indicator" role="status" data-state={state}>
      <span className="turn-indicator__label">{label}</span>
      {detail !== null && <span className="turn-indicator__detail">{detail}</span>}
    </div>
  )
}
