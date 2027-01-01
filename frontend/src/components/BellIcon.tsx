import './BellIcon.css'

/** 未読の印。色だけに頼らず「！」で見分ける。押す所の名前で伝えるので、読み上げない */
export const UnreadMark = () => (
  <span className="unread-mark" aria-hidden="true">
    !
  </span>
)

export function BellIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M4 17.5h16M6 17.5V11a6 6 0 0 1 12 0v6.5M10 20.5a2 2 0 0 0 4 0M12 5V3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}
