import { dateText } from '../presentation/inboxText'
import { APP_VERSION, RELEASES } from '../presentation/releaseNotes'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './InboxDialog.css'
import './ReleaseNotesDialog.css'

export interface ReleaseNotesDialogProps {
  open: boolean
  onBack: () => void
  onClose: () => void
}

/** 版ごとのリリースノート（デザイン CX-093）。いまの版だけを開いておく */
export function ReleaseNotesDialog({ open, onBack, onClose }: ReleaseNotesDialogProps) {
  return (
    <Dialog
      open={open}
      title="リリースノート"
      className="release-notes"
      closeOnBackdrop
      onClose={onClose}
      actions={
        <>
          <Button onClick={onBack}>通知に戻る</Button>
          <Button onClick={onClose}>閉じる</Button>
        </>
      }
    >
      <div className="release-notes__list">
        {RELEASES.map(({ version, date, sections }) => (
          <details key={version} open={version === APP_VERSION}>
            <summary>
              <strong>バージョン {version}</strong>
              <span>{dateText(date)}</span>
              {version === APP_VERSION && <span className="inbox__label">使用中</span>}
            </summary>
            <div className="release-notes__body">
              {sections.map(({ title, texts, items }, index) => (
                <section key={index}>
                  {title && <h3>{title}</h3>}
                  {texts.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                  {items.length > 0 && (
                    <ul>
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </details>
        ))}
      </div>
    </Dialog>
  )
}
