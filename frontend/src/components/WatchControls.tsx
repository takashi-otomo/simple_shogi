import { WATCH_SPEEDS } from '../domain/settings/settings'
import type { WatchSpeed } from '../domain/settings/types'
import { WATCH_SPEED_LABELS } from '../presentation/format'
import { Button } from './Button'
import './WatchControls.css'

export interface WatchControlsProps {
  paused: boolean
  /** 「1手進める」の手を考えている間 */
  stepping: boolean
  speed: WatchSpeed
  onTogglePause: () => void
  onStep: () => void
  onChangeSpeed: (speed: WatchSpeed) => void
}

/** 観戦の操作。盤のすぐ上の状態の行に置く */
export function WatchControls({
  paused,
  stepping,
  speed,
  onTogglePause,
  onStep,
  onChangeSpeed
}: WatchControlsProps) {
  return (
    <div className="watch-controls" role="group" aria-label="観戦の操作">
      <Button size="sm" onClick={onTogglePause}>
        {paused ? '再開' : '一時停止'}
      </Button>
      <Button size="sm" disabled={!paused || stepping} onClick={onStep}>
        1手進める
      </Button>
      <label className="watch-controls__speed">
        <span>速さ</span>
        <select value={speed} onChange={(e) => onChangeSpeed(e.target.value as WatchSpeed)}>
          {WATCH_SPEEDS.map((value) => (
            <option key={value} value={value}>
              {WATCH_SPEED_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
