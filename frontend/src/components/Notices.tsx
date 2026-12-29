import type { Notice } from '../application/ports/noticeBoard'
import './Notices.css'

/** 運営からのお知らせ。なければ何も出さない */
export function Notices({ notices }: { notices: readonly Notice[] }) {
  if (notices.length === 0) return null
  return (
    <ul className="notices" aria-label="運営からのお知らせ">
      {notices.map(({ id, text, important }) => (
        <li key={id} data-important={important || undefined}>
          <strong>{important ? '大事なお知らせ' : 'お知らせ'}</strong>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  )
}
