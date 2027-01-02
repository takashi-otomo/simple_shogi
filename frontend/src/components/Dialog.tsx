import { useEffect, useId, useRef, type ReactNode } from 'react'
import './Dialog.css'

export interface DialogProps {
  open: boolean
  title: string
  message?: string
  children?: ReactNode
  actions: ReactNode
  onClose?: () => void
  /** 開いたときに選ぶ所。content は中身の先頭、ほかは操作のボタン */
  initialFocus?: 'first' | 'last' | 'content'
  className?: string
  /** 後ろの暗いところを押しても閉じる */
  closeOnBackdrop?: boolean
  /** 右上に × を置き、開いたときはそこを選ぶ。下の段に、別の操作が並ぶダイアログで使う */
  closeInCorner?: boolean
}

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** Tab で止まる要素。ラジオボタンの組は、選ばれている 1 つだけに止まる */
function tabStops(dialog: HTMLElement): HTMLElement[] {
  const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const isRadio = (item: HTMLElement): item is HTMLInputElement =>
    item instanceof HTMLInputElement && item.type === 'radio'
  const checkedNames = new Set(
    items.filter(isRadio).flatMap((radio) => (radio.checked ? [radio.name] : []))
  )
  return items.filter((item) => !isRadio(item) || item.checked || !checkedNames.has(item.name))
}

export function Dialog({
  open,
  title,
  message,
  children,
  actions,
  onClose,
  initialFocus = 'last',
  className,
  closeOnBackdrop = false,
  closeInCorner = false
}: DialogProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  /** 背景で押し始めたか。中の文字をなぞって背景で離したときに、閉じないようにする */
  const pressedBackdrop = useRef(false)

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const buttons = closeRef.current
      ? [closeRef.current]
      : initialFocus === 'content'
        ? dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE)
        : actionsRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)')
    buttons?.[initialFocus === 'last' ? buttons.length - 1 : 0]?.focus()
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [open, initialFocus])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      // ダイアログを重ねたときは、手前（文書の中で後ろ）の 1 つだけが受ける
      const open = [...document.querySelectorAll('[role="dialog"]')]
      if (open.at(-1) !== dialogRef.current) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const items = tabStops(dialogRef.current)
      const index = items.indexOf(document.activeElement as HTMLElement)
      const leaving = event.shiftKey ? index <= 0 : index === -1 || index === items.length - 1
      if (!leaving) return
      event.preventDefault()
      items[event.shiftKey ? items.length - 1 : 0]?.focus()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="dialog-scrim"
      // 背景を押してもダイアログ内のフォーカスを失わないようにする
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
        if (pressedBackdrop.current) event.preventDefault()
      }}
      onClick={(event) => {
        const pressed = pressedBackdrop.current
        pressedBackdrop.current = false
        if (closeOnBackdrop && pressed && event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        ref={dialogRef}
        className={className ? `dialog ${className}` : 'dialog'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        {closeInCorner && (
          <button
            ref={closeRef}
            type="button"
            className="dialog__close"
            aria-label="閉じる"
            title="閉じる"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        )}
        {message && <p className="dialog__message">{message}</p>}
        {children}
        <div ref={actionsRef} className="dialog__actions">
          {actions}
        </div>
      </div>
    </div>
  )
}
