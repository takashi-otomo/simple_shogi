import { formatClock } from '../presentation/format'
import { playerMark, playerName } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'
import type { PlayerClockLimit } from '../domain/clock/types'
import './PlayerPlate.css'

/** 残りがこの秒数以下で手番のときは警告の色にする */
export const WARNING_SECONDS = 10

export interface PlayerPlateProps {
  owner: Player
  active: boolean
  totalSeconds: number
  thinkSeconds: number
  /** 表示名。省略時は「先手」「後手」 */
  name?: string
  /** 持ち時間があるときの残り時間。null や省略なら使った合計を大きく表示する */
  limit?: PlayerClockLimit | null
}

export function PlayerPlate({
  owner,
  active,
  totalSeconds,
  thinkSeconds,
  name,
  limit
}: PlayerPlateProps) {
  const label = name || playerName(owner)
  // 大きく出す数字（持ち時間があれば残り、なければ使った合計）と、添える小さな文字
  let big = formatClock(totalSeconds)
  // 大きい数字の意味（リデザイン #99、デザイン CX-007 の時計のラベル）
  let meaning = '消費時間'
  let sub: string | null = null
  let warning = false
  const consideration = limit?.inByoyomi ? limit.consideration : undefined
  if (limit) {
    meaning = '残り時間'
    if (limit.inByoyomi) {
      big = String(limit.byoyomiLeft ?? 0)
      meaning = consideration?.active ? '考慮時間' : '秒読み残り'
      sub = '秒'
      // 考慮時間が残っていれば、0 秒になっても負けない
      warning = !consideration?.left && (limit.byoyomiLeft ?? 0) <= WARNING_SECONDS
    } else {
      big = formatClock(limit.mainLeft)
      if (limit.byoyomiLeft !== null) sub = `秒読み ${limit.byoyomiLeft}秒`
      // 秒読みが無い設定では、持ち時間の残りが少ないときに警告する
      warning = limit.byoyomiLeft === null && limit.mainLeft <= WARNING_SECONDS
    }
  }

  return (
    <div
      className="player-plate"
      data-active={active}
      data-low-time={limit ? active && warning : undefined}
    >
      <div className="player-plate__head">
        <span className="player-plate__name" title={label}>
          <span className="player-plate__mark">{playerMark(owner)}</span>
          <span className="player-plate__label">{label}</span>
        </span>
        {active && (
          <span className="player-plate__status">
            <span className="player-plate__think">この手 {formatClock(thinkSeconds)}</span>
            <span className="player-plate__badge">指す番</span>
          </span>
        )}
      </div>
      <span className="player-plate__main">
        <span className="player-plate__meaning">{meaning}</span>
        <span className="player-plate__total">{big}</span>
        {sub && <span className="player-plate__sub">{sub}</span>}
        {consideration && (
          <span className="player-plate__sub">
            {`${consideration.active ? '' : '考慮時間 '}あと ${consideration.left}回`}
          </span>
        )}
        {limit && active && warning && (
          <span className="player-plate__warning">{`残り${WARNING_SECONDS}秒以下`}</span>
        )}
      </span>
    </div>
  )
}
