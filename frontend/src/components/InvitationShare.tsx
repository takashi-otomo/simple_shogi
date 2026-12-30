/** 招待を相手に渡す。リンク・QR コード・共有先（デザイン 02x） */
import { useEffect, useMemo, useState } from 'react'
import type { InvitationSender } from '../application/ports/invitationSender'
import {
  expiryText,
  INVITATION_TITLE,
  invitationText,
  qrModules,
  sharePages
} from '../presentation/invitation'
import { Button } from './Button'
import './InvitationShare.css'

/** 読み取りに要る、まわりの余白（点の数） */
const QUIET = 4

function QrCode({ modules }: { modules: ReturnType<typeof qrModules> }) {
  const size = modules.length + QUIET * 2
  const path = modules
    .flatMap((row, y) => row.map((dark, x) => dark && `M${x + QUIET} ${y + QUIET}h1v1h-1z`))
    .filter(Boolean)
    .join('')
  return (
    <svg
      className="invitation-qr"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="招待の QR コード"
      shapeRendering="crispEdges"
    >
      <path d={path} />
    </svg>
  )
}

export interface InvitationShareProps {
  link: string
  /** 使えなくなる時刻（ミリ秒） */
  expiresAt: number | undefined
  sender: InvitationSender
  onCopy: (text: string) => Promise<unknown>
}

export function InvitationShare({ link, expiresAt, sender, onCopy }: InvitationShareProps) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const [image, setImage] = useState<Blob | null>(null)
  const [imageCopied, setImageCopied] = useState<boolean | null>(null)
  const modules = useMemo(() => qrModules(link), [link])
  const expiry = expiryText(expiresAt)

  // 押してから作ると、共有やコピーを「利用者の操作の直後」と認めないブラウザーがある
  useEffect(() => {
    let current = true
    sender
      .draw({
        title: INVITATION_TITLE,
        modules,
        lines: [`有効期限: ${expiry}`, '先に開いた 1 人と対局できます'],
        link
      })
      .then(
        (drawn) => current && setImage(drawn),
        () => {}
      )
    return () => {
      current = false
    }
  }, [sender, modules, expiry, link])

  const copy = () =>
    onCopy(link).then(
      () => setCopied(true),
      () => setCopied(false)
    )
  const copyImage = () => {
    if (!image) return setImageCopied(false)
    sender.copy(image).then(
      () => {
        setImageCopied(true)
        // クリップボードの中身が、リンクから画像に替わった
        setCopied(null)
      },
      () => setImageCopied(false)
    )
  }
  const share = sender.onPhone ? sender.share : null

  return (
    <>
      <div className="online-link">
        <input
          type="text"
          readOnly
          aria-label="招待のリンク"
          value={link}
          onFocus={(event) => event.target.select()}
        />
        {share && (
          <Button kind="primary" onClick={() => void share(invitationText(link, expiresAt), image)}>
            共有する
          </Button>
        )}
        <Button kind={share ? 'secondary' : 'primary'} onClick={copy}>
          {copied ? 'コピーしました' : 'リンクをコピー'}
        </Button>
      </div>
      {copied === false && (
        <p className="online-problem" role="alert">
          コピーできませんでした。リンクを選んで、コピーしてください。
        </p>
      )}
      <div className="invitation-card">
        <QrCode modules={modules} />
        <div>
          <p className="invitation-card__label">有効期限</p>
          <p className="invitation-card__expiry">{expiry}</p>
          <p className="online-hint">カメラでも読み取れます。</p>
          <Button disabled={!image} onClick={() => image && sender.save(image)}>
            QR コードを保存
          </Button>
        </div>
      </div>
      <div className="invitation-pages" role="group" aria-label="共有先">
        <span aria-hidden="true">共有先</span>
        {sharePages(link, expiresAt, sender.onPhone).map(({ name, href }) => (
          <a
            key={name}
            className="button"
            data-kind="secondary"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name} で共有（新しい画面で開く）`}
            onClick={copyImage}
          >
            {name}
          </a>
        ))}
      </div>
      {imageCopied !== null && (
        <p className="online-hint" role="status">
          {imageCopied
            ? 'QR コードの画像をコピーしました。投稿やトークの画面に貼り付けられます。'
            : 'QR コードの画像も送るときは、「QR コードを保存」で保存して、付けてください。'}
        </p>
      )}
    </>
  )
}
