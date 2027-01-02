import { formatClock } from '../presentation/format'
import type { GameStatus } from '../domain/game/types'
import { BellIcon, UnreadMark } from './BellIcon'
import { Button } from './Button'
import { Logo } from './Logo'
import { OfficialAccounts } from './OfficialAccounts'
import { ToggleButton } from './ToggleButton'
import './AppHeader.css'

/** 画面のモード。対局と詰将棋を、同じ盤の場所で切り替える */
export type AppMode = 'game' | 'tsume'

export interface AppHeaderProps {
  mode: AppMode
  /** いまの遊び方の名前 */
  modeName: string
  /** 遊び方を選ぶ画面を開く */
  onOpenModes: () => void
  status: GameStatus
  elapsedSeconds: number
  /** 「待った」で戻せる手があるか */
  canUndo: boolean
  /** 駒音・王手の音が有効か */
  soundEnabled: boolean
  onToggleSound: () => void
  /** 盤に利きの数を表示しているか */
  showAttacks: boolean
  onToggleAttacks: () => void
  /** 相手の駒や再生の駒を、動かして見せるか */
  animatesMoves: boolean
  onToggleAnimation: () => void
  onStart: () => void
  onUndo: () => void
  onResign: () => void
  /** 渡すと、「投了」の代わりに「観戦を終える」を出す */
  onEndWatch?: () => void
  /** 渡さなければ押せない */
  onReset?: () => void
  onOpenGuide: () => void
  onOpenInbox: () => void
  /** 読んでいない通知があるか */
  unread: boolean
  /** 渡すとスマホの形にする。対局の操作だけを置き、ほかは「メニュー」に入れる（#213） */
  onOpenMenu?: () => void
  /** スマホの詰将棋で、画面の操作を差し込む場所を受け取る */
  slotRef?: (element: HTMLElement | null) => void
}

export function AppHeader({
  mode,
  modeName,
  onOpenModes,
  status,
  elapsedSeconds,
  canUndo,
  soundEnabled,
  onToggleSound,
  showAttacks,
  onToggleAttacks,
  animatesMoves,
  onToggleAnimation,
  onStart,
  onUndo,
  onResign,
  onEndWatch,
  onReset,
  onOpenGuide,
  onOpenInbox,
  unread,
  onOpenMenu,
  slotRef
}: AppHeaderProps) {
  const compact = onOpenMenu !== undefined
  const start = status !== 'playing' && (
    <Button kind="primary" onClick={onStart}>
      {status === 'idle' ? '対局を始める' : '新しい対局を始める'}
    </Button>
  )
  const undo = (
    <Button disabled={!canUndo} onClick={onUndo}>
      待った
    </Button>
  )
  const endGame = onEndWatch ? (
    <Button kind="danger-outline" onClick={onEndWatch}>
      観戦を終える
    </Button>
  ) : (
    <Button kind="danger-outline" disabled={status !== 'playing'} onClick={onResign}>
      投了
    </Button>
  )

  return (
    <header className="app-header">
      {!compact && (
        <div className="app-header__brand">
          <Logo size={34} />
          <span>シンプル将棋</span>
        </div>
      )}
      <button
        type="button"
        className="app-header__mode"
        aria-label={`モード: ${modeName}`}
        aria-haspopup="dialog"
        onClick={onOpenModes}
      >
        {modeName}
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      {!compact && <OfficialAccounts />}
      <div className="app-header__actions">
        {mode === 'game' && compact && (
          <div className="app-header__group" role="group" aria-label="対局の操作">
            {/* 観戦では「待った」を出さない。対局前と終局後は、始める操作だけ */}
            {status !== 'playing' ? (
              start
            ) : (
              <>
                {!onEndWatch && undo}
                {endGame}
              </>
            )}
          </div>
        )}
        {mode === 'game' && !compact && (
          <>
            <div className="app-header__time">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path
                  d="M3 1h10M3 15h10M4 1c0 4 4 5 4 7s-4 3-4 7M12 1c0 4-4 5-4 7s4 3 4 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
              <span className="app-header__time-label">対局経過</span>
              <span className="app-header__time-value">{formatClock(elapsedSeconds)}</span>
            </div>
            {/* 対局の操作と補助の操作を、間隔で分ける（リデザイン #99、デザイン CX-007） */}
            <div className="app-header__group" role="group" aria-label="対局の操作">
              {start}
              {undo}
              {endGame}
              <Button disabled={!onReset} onClick={onReset}>
                初めからやり直す
              </Button>
            </div>
          </>
        )}
        {compact && mode === 'tsume' && <div className="app-header__group" ref={slotRef} />}
        {compact ? (
          <button
            type="button"
            className="app-header__menu"
            aria-label={unread ? 'メニュー、未読の通知あり' : 'メニュー'}
            aria-haspopup="dialog"
            onClick={onOpenMenu}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" />
            </svg>
            {unread && <UnreadMark />}
          </button>
        ) : (
          <div
            className="app-header__group app-header__group--sub"
            role="group"
            aria-label="補助の操作"
          >
            <ToggleButton label="利き" pressed={showAttacks} onToggle={onToggleAttacks} />
            <ToggleButton
              label="動き"
              name="駒の動き"
              pressed={animatesMoves}
              onToggle={onToggleAnimation}
            />
            <ToggleButton label="音" pressed={soundEnabled} onToggle={onToggleSound} />
            <Button kind="quiet" onClick={onOpenGuide}>
              遊び方
            </Button>
            <button
              type="button"
              className="app-header__bell"
              aria-label={unread ? '通知を開く、未読あり' : '通知を開く'}
              aria-haspopup="dialog"
              title="通知"
              onClick={onOpenInbox}
            >
              <BellIcon />
              {unread && <UnreadMark />}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
