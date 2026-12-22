import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import './KifuExport.css'

export interface KifuExportProps {
  /** 失敗した Promise を返すと、コピーできなかったことを表示する */
  onCopy: () => Promise<void>
  onSave: () => void
  /** 指し手が 0 のとき */
  disabled?: boolean
}

/** コピー結果の表示を消すまでの時間（ミリ秒） */
const MESSAGE_MS = 3000

/** 棋譜のコピーと保存の操作 */
export function KifuExport({ onCopy, onSave, disabled = false }: KifuExportProps) {
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (text: string) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), MESSAGE_MS)
  }

  const copy = async () => {
    try {
      await onCopy()
      show('コピーしました')
    } catch {
      show('コピーできませんでした')
    }
  }

  return (
    <div className="kifu-export">
      <Button kind="quiet" size="sm" disabled={disabled} onClick={copy}>
        棋譜をコピー
      </Button>
      <Button kind="quiet" size="sm" disabled={disabled} onClick={onSave}>
        棋譜を保存
      </Button>
      <span className="kifu-export__message" aria-live="polite">
        {message}
      </span>
    </div>
  )
}
