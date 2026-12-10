import { useEffect, useRef } from 'react'
import './MoveList.css'

export interface MoveListProps {
  entries: string[]
}

export function MoveList({ entries }: MoveListProps) {
  const lastRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    lastRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [entries])

  if (entries.length === 0) {
    return (
      <div className="move-list__empty">
        <p>まだ一手も指していません</p>
        <p className="move-list__hint">先手の駒を選ぶと、動かせるマスが表示されます</p>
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
