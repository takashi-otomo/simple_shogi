import type { Fullscreen } from '../hooks/useFullscreen'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { OfficialAccounts } from './OfficialAccounts'
import { BellIcon } from './BellIcon'
import type { AppMode } from './AppHeader'
import { ToggleButton } from './ToggleButton'
import './AppMenu.css'

export interface AppMenuProps {
  open: boolean
  mode: AppMode
  showAttacks: boolean
  animatesMoves: boolean
  soundEnabled: boolean
  /** 全画面の切り替え。使えないブラウザでは null で、項目を出さない */
  fullscreen: Fullscreen | null
  onClose: () => void
  /** 渡さなければ、項目を出さない */
  onReset?: () => void
  onOpenKifu: () => void
  onOpenHistory: () => void
  onToggleAttacks: () => void
  onToggleAnimation: () => void
  onToggleSound: () => void
  onOpenGuide: () => void
  onOpenInbox: () => void
  /** 読んでいない通知があるか */
  unread: boolean
}

/** スマホの画面で、ヘッダーに置かない操作を下から出す（#213） */
export function AppMenu({
  open,
  mode,
  showAttacks,
  animatesMoves,
  soundEnabled,
  fullscreen,
  onClose,
  onReset,
  onOpenKifu,
  onOpenHistory,
  onToggleAttacks,
  onToggleAnimation,
  onToggleSound,
  onOpenGuide,
  onOpenInbox,
  unread
}: AppMenuProps) {
  /** メニューを閉じてから、次の画面を開く */
  const leave = (next: () => void) => () => {
    onClose()
    next()
  }

  const toggle = (name: string, label: string, on: boolean, onClick: () => void) => (
    <ToggleButton
      className="app-menu__item"
      label={label}
      name={name}
      pressed={on}
      onToggle={onClick}
    />
  )

  const item = (label: string, onClick: () => void, kind?: 'danger') => (
    <button type="button" className="app-menu__item" data-kind={kind} onClick={onClick}>
      {label}
    </button>
  )

  return (
    <Dialog
      open={open}
      title="メニュー"
      className="app-menu"
      closeOnBackdrop
      onClose={onClose}
      actions={<Button onClick={onClose}>閉じる</Button>}
    >
      <div className="app-menu__items">
        {mode === 'game' && (
          <>
            {onReset && item('初めからやり直す', leave(onReset), 'danger')}
            {item('棋譜', leave(onOpenKifu))}
            {item('対局履歴', leave(onOpenHistory))}
          </>
        )}
        {toggle('利き', '利き', showAttacks, onToggleAttacks)}
        {toggle('駒の動き', '動き', animatesMoves, onToggleAnimation)}
        {toggle('音', '音', soundEnabled, onToggleSound)}
        {fullscreen && toggle('全画面', '全画面', fullscreen.active, fullscreen.toggle)}
        {item('遊び方', leave(onOpenGuide))}
        <button
          type="button"
          className="app-menu__item"
          aria-label={unread ? '通知、未読あり' : '通知'}
          onClick={leave(onOpenInbox)}
        >
          <span className="app-menu__inbox">
            <BellIcon size={18} />
            通知
          </span>
          {unread && <span className="app-menu__unread">未読</span>}
        </button>
        <OfficialAccounts />
      </div>
    </Dialog>
  )
}
