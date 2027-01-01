import { Fragment } from 'react'
import { readNoticeText, type NoticePart } from '../application/online/noticeText'
import type { Notice } from '../application/ports/noticeBoard'
import './Notices.css'

const Line = ({ parts }: { parts: readonly NoticePart[] }) =>
  parts.map((part, index) => {
    if (part.kind === 'text') return <Fragment key={index}>{part.text}</Fragment>
    if (part.kind === 'bold') return <b key={index}>{part.text}</b>
    return (
      <a key={index} href={part.href} target="_blank" rel="noreferrer">
        {part.text}
      </a>
    )
  })

/** 本文。Markdown の太字・リンク・箇条書き・改行を使える */
export const NoticeText = ({ text }: { text: string }) =>
  readNoticeText(text).map(({ kind, lines }, index) =>
    kind === 'list' ? (
      <ul key={index}>
        {lines.map((parts, item) => (
          <li key={item}>
            <Line parts={parts} />
          </li>
        ))}
      </ul>
    ) : (
      <p key={index}>
        {lines.map((parts, row) => (
          <Fragment key={row}>
            {row > 0 && <br />}
            <Line parts={parts} />
          </Fragment>
        ))}
      </p>
    )
  )

/** 運営からのお知らせ。なければ何も出さない */
export function Notices({ notices }: { notices: readonly Notice[] }) {
  if (notices.length === 0) return null
  return (
    <ul className="notices" aria-label="運営からのお知らせ">
      {notices.map(({ id, text, important }) => (
        <li key={id} className="notices__item" data-important={important || undefined}>
          <strong>{important ? '大事なお知らせ' : 'お知らせ'}</strong>
          <div className="notices__text">
            <NoticeText text={text} />
          </div>
        </li>
      ))}
    </ul>
  )
}
