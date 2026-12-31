import './ToggleButton.css'

export interface ToggleButtonProps {
  /** 画面に出す名前 */
  label: string
  /** 読み上げる名前。渡さなければ label と同じ */
  name?: string
  pressed: boolean
  onToggle: () => void
  className?: string
}

/** あり・なしの切り替え。押せることと、いまの状態を、つまみの付いたスイッチの形で示す */
export function ToggleButton({
  label,
  name = label,
  pressed,
  onToggle,
  className = ''
}: ToggleButtonProps) {
  return (
    <button
      type="button"
      className={`toggle ${className}`}
      aria-label={name}
      aria-pressed={pressed}
      onClick={onToggle}
    >
      <span>{label}</span> <span className="toggle__switch">{pressed ? 'あり' : 'なし'}</span>
    </button>
  )
}
