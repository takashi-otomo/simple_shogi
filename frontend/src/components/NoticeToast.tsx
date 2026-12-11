import { useEffect, useRef } from 'react'
import './NoticeToast.css'

export interface NoticeToastProps {
  notice: { title: string; body: string } | null
  onDismiss: () => void
  durationMs?: number
}

export function NoticeToast({ notice, onDismiss, durationMs = 5000 }: NoticeToastProps) {
  const onDismissRef = useRef(onDismiss)
  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  // 呼び出し側が毎回新しいオブジェクトを作ってもタイマーが延びないよう、中身で比較する
  const title = notice?.title
  const body = notice?.body
  useEffect(() => {
    if (title === undefined) return
    const timer = setTimeout(() => onDismissRef.current(), durationMs)
    return () => clearTimeout(timer)
  }, [title, body, durationMs])

  if (!notice) return null

  return (
    <div className="notice-toast" role="status">
      <p className="notice-toast__title">{notice.title}</p>
      <p className="notice-toast__body">{notice.body}</p>
    </div>
  )
}
