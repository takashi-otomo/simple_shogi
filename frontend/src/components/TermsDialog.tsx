import { useState } from 'react'
import { POLICY_TITLE, TERMS_CHANGES, TERMS_TITLE } from '../presentation/terms'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { SitePolicy, type SitePolicyProps } from './SitePolicy'
import { TermsText } from './TermsText'
import './TermsDialog.css'

export interface TermsDialogProps extends SitePolicyProps {
  /** 前の版を読んだことがあるか。あれば、変わった点を先に出す */
  updated: boolean
  changes?: readonly string[]
  onAgree: () => void
}

/** はじめて開いたときと、規約が変わった後に開いたときに、読んでもらう画面。読むまで先に進めない */
export function TermsDialog({
  updated,
  changes = TERMS_CHANGES,
  onAgree,
  ...policy
}: TermsDialogProps) {
  const [agreed, setAgreed] = useState(false)
  return (
    <Dialog
      open
      title={updated ? '利用規約が変わりました' : 'はじめにお読みください'}
      message={
        updated
          ? '続けて使う前に、変わった点と全文を確かめてください。'
          : '使い始める前に、利用規約とサイトポリシーを確かめてください。'
      }
      className="terms-dialog"
      initialFocus="content"
      actions={
        <>
          <label className="terms-dialog__agree">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            読んで、同意します
          </label>
          <Button kind="primary" disabled={!agreed} onClick={onAgree}>
            {updated ? '続ける' : '始める'}
          </Button>
        </>
      }
    >
      <div className="terms-dialog__body" tabIndex={0} role="region" aria-label="規約の本文">
        {updated && changes.length > 0 && (
          <section className="terms-dialog__changes">
            <h3>変わった点</h3>
            <ul>
              {changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </section>
        )}
        <h3>{TERMS_TITLE}</h3>
        <TermsText />
        <h3>{POLICY_TITLE}</h3>
        <SitePolicy {...policy} />
      </div>
    </Dialog>
  )
}
