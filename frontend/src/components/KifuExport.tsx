import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import './KifuExport.css'

export interface KifuExportProps {
  /** 押されたときに KIF の文字列を作る */
  getKif: () => string
  /** 例: 'shogi_20261219_1000.kifu'。関数なら保存するときに作る */
  fileName: string | (() => string)
  /** 指し手が 0 のとき */
  disabled?: boolean
}

/** コピー結果の表示を消すまでの時間（ミリ秒） */
const MESSAGE_MS = 3000

/** 棋譜のコピーと保存の操作 */
export function KifuExport({ getKif, fileName, disabled = false }: KifuExportProps) {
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
      await navigator.clipboard.writeText(getKif())
      show('コピーしました')
    } catch {
      show('コピーできませんでした')
    }
  }

  const save = () => {
    const blob = new Blob([getKif()], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = typeof fileName === 'function' ? fileName() : fileName
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="kifu-export">
      <Button kind="quiet" size="sm" disabled={disabled} onClick={copy}>
        棋譜をコピー
      </Button>
      <Button kind="quiet" size="sm" disabled={disabled} onClick={save}>
        棋譜を保存
      </Button>
      <span className="kifu-export__message" aria-live="polite">
        {message}
      </span>
    </div>
  )
}
