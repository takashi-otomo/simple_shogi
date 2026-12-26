import { useEffect, useRef } from 'react'
import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import type { GameStatus } from '../domain/game/types'
import './MoveList.css'

export interface MoveListProps {
  entries: readonly string[]
  /** 対局の状態。0 手のときの案内を切り替える（対局前に駒を選ぶよう案内しない） */
  status: GameStatus
  handicap?: Handicap | null
}

export function MoveList({ entries, status, handicap }: MoveListProps) {
  const lastRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    lastRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [entries])

  if (entries.length === 0) {
    if (status === 'idle') {
      return (
        <div className="move-list__empty">
          <p>対局はまだ始まっていません</p>
          <p className="move-list__hint">「対局を始める」を押すと、指せるようになります</p>
        </div>
      )
    }
    return (
      <div className="move-list__empty">
        <p>まだ一手も指していません</p>
        {status === 'playing' && (
          <p className="move-list__hint">
            {`${sideTitle(handicap ? 'gote' : 'sente', handicap)}の駒を選ぶと、動かせるマスが表示されます`}
          </p>
        )}
      </div>
    )
  }

  return (
    <ol className="move-list" aria-label="棋譜">
      {entries.map((notation, index) => {
        const isLast = index === entries.length - 1
        return (
          <li
            key={index}
            ref={isLast ? lastRef : undefined}
            className="move-list__item"
            aria-current={isLast ? 'true' : undefined}
          >
            <span className="move-list__number">{index + 1}</span>
            <span>{notation}</span>
          </li>
        )
      })}
    </ol>
  )
}
