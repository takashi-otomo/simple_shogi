import type { Notice } from '../application/ports/noticeBoard'
import type { StoryId } from '../domain/cpu/character'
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
  onOpenStory: (story: StoryId) => void
  onClose: () => void
}

/** 通知の一覧（デザイン CX-093）。運営からのお知らせは日付がなく、いま出ているものなので、先頭に置く */
export function InboxDialog({
  open,
  items,
  notices,
  onOpenReleases,
  onOpenStory,
  onClose
}: InboxDialogProps) {
  return (
    <Dialog
      open={open}
      title="通知"
      className="inbox"
      closeOnBackdrop
      onClose={onClose}
      actions={<Button onClick={onClose}>閉じる</Button>}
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
        {items.map(({ id, label, title, detail, date, unread, story }) => (
          <li key={id}>
            <button
              type="button"
              className="inbox__item inbox__item--link"
              onClick={() => (story ? onOpenStory(story) : onOpenReleases())}
            >
              <span className="inbox__meta">
                {unread && (
                  <span className="inbox__label" data-strong>
                    未読
                  </span>
                )}
                <span className="inbox__label">{label}</span>
                {date && <span>{date}</span>}
              </span>
              <strong>{title}</strong>
              {detail && <span className="inbox__detail">{detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
