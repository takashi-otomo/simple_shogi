import { useRef } from 'react'
import type { Notice } from '../application/ports/noticeBoard'
import type { InboxItem } from '../presentation/inboxText'
import { APP_VERSION } from '../presentation/releaseNotes'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { NoticeText } from './Notices'
import './InboxDialog.css'

export interface InboxDialogProps {
  open: boolean
  items: readonly InboxItem[]
  /** 運営からのお知らせ */
  notices: readonly Notice[]
  onOpenReleases: () => void
  /** 知らせを押したとき */
  onSelect: (item: InboxItem) => void
  onReadAll: () => void
  onClose: () => void
}

/** 通知の一覧（デザイン CX-093）。運営からのお知らせは日付がなく、いま出ているものなので、先頭に置く */
export function InboxDialog({
  open,
  items,
  notices,
  onOpenReleases,
  onSelect,
  onReadAll,
  onClose
}: InboxDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={open}
      title="通知"
      className="inbox"
      closeOnBackdrop
      onClose={onClose}
      actions={
        <>
          {items.some(({ unread }) => unread) && (
            <Button
              onClick={() => {
                // このボタンは消えるので、選んでいる所がなくならないようにする
                closeRef.current?.focus()
                onReadAll()
              }}
            >
              すべて既読にする
            </Button>
          )}
          <Button ref={closeRef} onClick={onClose}>
            閉じる
          </Button>
        </>
      }
    >
      <p className="inbox__version">
        <span>バージョン {APP_VERSION}</span>
        <button type="button" onClick={onOpenReleases}>
          リリースノート
        </button>
      </p>
      <ul className="inbox__items">
        {notices.map(({ id, text, important }) => (
          <li key={`notice:${id}`} className="inbox__item">
            <span className="inbox__meta">
              <span className="inbox__label" data-strong={important || undefined}>
                {important ? '大事なお知らせ' : '運営からのお知らせ'}
              </span>
            </span>
            <div className="notices__text">
              <NoticeText text={text} />
            </div>
          </li>
        ))}
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="inbox__item inbox__item--link"
              onClick={() => onSelect(item)}
            >
              <span className="inbox__meta">
                {item.unread && (
                  <span className="inbox__label" data-strong>
                    未読
                  </span>
                )}
                <span className="inbox__label">{item.label}</span>
                {item.date && <span>{item.date}</span>}
              </span>
              <strong>{item.title}</strong>
              {item.detail && <span className="inbox__detail">{item.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
