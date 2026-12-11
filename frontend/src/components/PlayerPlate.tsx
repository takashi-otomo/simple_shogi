import { formatClock } from '../domain/format'
import { playerMark, playerName } from '../domain/pieces'
import type { Player } from '../domain/types'
import './PlayerPlate.css'

export interface PlayerPlateProps {
  owner: Player
  active: boolean
  totalSeconds: number
  thinkSeconds: number
}

export function PlayerPlate({ owner, active, totalSeconds, thinkSeconds }: PlayerPlateProps) {
  return (
    <div className="player-plate" data-active={active}>
      <div className="player-plate__head">
        <span className="player-plate__name">
          {playerMark(owner)} {playerName(owner)}
        </span>
        {active && <span className="player-plate__badge">指す番</span>}
      </div>
      <span className="player-plate__total">{formatClock(totalSeconds)}</span>
      {active && <span className="player-plate__think">この手 {formatClock(thinkSeconds)}</span>}
    </div>
  )
}
