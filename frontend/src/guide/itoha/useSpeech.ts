import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ItohaRig } from './ItohaRig'
import type { ItohaLine } from './talks'
import { speechSeconds } from './visemes'

/** 話し終えてから、次へ進むまで */
const AFTER_LINE_MS = 900
/** 文字を出すときの、1 文字の重み。句読点で少し休む */
const weight = (char: string) => (char === '、' ? 3 : char === '。' ? 5 : 1)

/**
 * せりふを 1 文字ずつ出し、読みに合わせて口を動かす。
 * turn は、同じせりふをもう一度話すときも新しいオブジェクトにする。null の間は話さない
 */
export function useSpeech(
  turn: { line: ItohaLine } | null,
  animates: boolean,
  rig: RefObject<ItohaRig | null>,
  onSpoken: () => void
) {
  const [shown, setShown] = useState<{ turn: object | null; length: number }>({
    turn: null,
    length: 0
  })
  const skipNow = useRef<(() => void) | null>(null)
  const spoken = useRef(onSpoken)
  useEffect(() => {
    spoken.current = onSpoken
  })

  useEffect(() => {
    if (!turn || !animates) return
    const { text, yomi } = turn.line
    const chars = [...text]
    const unit = (speechSeconds(yomi) * 1000) / chars.reduce((sum, char) => sum + weight(char), 0)
    const speaker = rig.current
    let timer: ReturnType<typeof setTimeout>
    let count = 0
    const finish = () => {
      skipNow.current = null
      timer = setTimeout(() => spoken.current(), AFTER_LINE_MS)
    }
    const type = () => {
      const char = chars[count++]
      setShown({ turn, length: chars.slice(0, count).join('').length })
      if (count < chars.length) timer = setTimeout(type, unit * weight(char))
      else finish()
    }
    timer = setTimeout(type, unit)
    skipNow.current = () => {
      clearTimeout(timer)
      speaker?.hush()
      setShown({ turn, length: text.length })
      finish()
    }
    speaker?.speak(yomi)
    return () => {
      clearTimeout(timer)
      skipNow.current = null
      speaker?.hush()
    }
  }, [turn, animates, rig])

  const typed = !turn
    ? 0
    : !animates
      ? turn.line.text.length
      : shown.turn === turn
        ? shown.length
        : 0
  return { typed, skip: useCallback(() => skipNow.current?.(), []) }
}
