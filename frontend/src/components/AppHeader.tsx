import { useState } from 'react'
import { formatClock } from '../domain/format'
import type { GameStatus } from '../domain/types'
import { GuideDialog } from '../guide/GuideDialog'
import { Button } from './Button'
import { Logo } from './Logo'
import { TurnIndicator, type TurnIndicatorProps } from './TurnIndicator'
import './AppHeader.css'

export interface AppHeaderProps {
  status: GameStatus
  turn: TurnIndicatorProps
  elapsedSeconds: number
  /** 「待った」で戻せる手があるか */
  canUndo: boolean
  /** 駒音・王手の音が有効か */
  soundEnabled: boolean
  onToggleSound: () => void
  onStart: () => void
  onUndo: () => void
  onResign: () => void
  onReset: () => void
}

export function AppHeader({
  status,
  turn,
  elapsedSeconds,
  canUndo,
  soundEnabled,
  onToggleSound,
  onStart,
  onUndo,
  onResign,
  onReset
}: AppHeaderProps) {
  const [guideOpen, setGuideOpen] = useState(false)

  return (
    <>
      <header className="app-header">
        <div className="app-header__brand">
          <Logo size={34} />
          <span>シンプル将棋</span>
        </div>
        <TurnIndicator {...turn} />
        <div className="app-header__actions">
          <div className="app-header__time">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M3 1h10M3 15h10M4 1c0 4 4 5 4 7s-4 3-4 7M12 1c0 4-4 5-4 7s4 3 4 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            </svg>
            <span>{formatClock(elapsedSeconds)}</span>
          </div>
          {status !== 'playing' && (
            <Button kind="primary" onClick={onStart}>
              {status === 'idle' ? '対局を始める' : '新しい対局を始める'}
            </Button>
          )}
          <Button disabled={!canUndo} onClick={onUndo}>
            待った
          </Button>
          <Button kind="danger-outline" disabled={status !== 'playing'} onClick={onResign}>
            投了
          </Button>
          <Button onClick={onReset}>初めからやり直す</Button>
          <Button kind="quiet" aria-label="音" aria-pressed={soundEnabled} onClick={onToggleSound}>
            音 {soundEnabled ? 'あり' : 'なし'}
          </Button>
          <Button kind="quiet" onClick={() => setGuideOpen(true)}>
            遊び方
          </Button>
        </div>
      </header>
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  )
}
