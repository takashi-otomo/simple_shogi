import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { GuideSpeed } from '../../application/ports/guideHelper'
import { SPEED_RATES } from './speed'
import type { HelperLine, HelperRig } from './types'
import { speechSeconds, yomiAfter } from './visemes'

/** 話し終えてから、次へ進むまで */
const AFTER_LINE_MS = 900
/** 文字を出すときの、1 文字の重み。句読点で少し休む */
const weight = (char: string) => (char === '、' ? 3 : char === '。' ? 5 : 1)
const weigh = (chars: readonly string[]) => chars.reduce((sum, char) => sum + weight(char), 0)

/**
 * せりふを 1 文字ずつ出し、読みに合わせて口を動かす。
 * turn は、同じせりふをもう一度話すときも新しいオブジェクトにする。null の間は話さない。
 * held の間は止まり、外れると続きから話す
 */
export function useSpeech(
  turn: { line: HelperLine } | null,
  {
    animates,
    speed,
    held,
    rig,
    onSpoken
  }: {
    animates: boolean
    speed: GuideSpeed
    held: boolean
    rig: RefObject<HelperRig | null>
    onSpoken: () => void
  }
) {
  const [shown, setShown] = useState<{ turn: object | null; count: number }>({
    turn: null,
    count: 0
  })
  /** どこまで出したか。止めて、続きから話すために覚えておく */
  const progress = useRef<{ turn: object | null; count: number }>({ turn: null, count: 0 })
  const finishNow = useRef<(() => void) | null>(null)
  const spoken = useRef(onSpoken)
  useEffect(() => {
    spoken.current = onSpoken
  })

  useEffect(() => {
    if (!turn || !animates) return
    if (progress.current.turn !== turn) progress.current = { turn, count: 0 }
    if (held) return
    const finish = () => setTimeout(() => spoken.current(), AFTER_LINE_MS)
    if (speed === 'instant') {
      const timer = finish()
      return () => clearTimeout(timer)
    }
    const { text, yomi } = turn.line
    const chars = [...text]
    const rate = SPEED_RATES[speed]
    const unit = (speechSeconds(yomi) * rate * 1000) / weigh(chars)
    const speaker = rig.current
    let timer: ReturnType<typeof setTimeout>
    const type = () => {
      const count = ++progress.current.count
      setShown({ turn, count })
      timer = count < chars.length ? setTimeout(type, unit * weight(chars[count - 1])) : finish()
    }
    finishNow.current = () => {
      clearTimeout(timer)
      speaker?.hush()
      timer = finish()
    }
    const { count } = progress.current
    if (count < chars.length) {
      timer = setTimeout(type, unit)
      speaker?.speak(yomiAfter(yomi, weigh(chars.slice(0, count)) / weigh(chars)), rate)
    } else timer = finish()
    return () => {
      clearTimeout(timer)
      finishNow.current = null
      speaker?.hush()
    }
  }, [animates, held, rig, speed, turn])

  /** 残りの文字を、すぐに全部出す。止めている間は、出したまま待つ */
  const skip = useCallback(() => {
    const { current } = progress
    if (!turn || !animates || current.turn !== turn) return
    const count = [...turn.line.text].length
    if (current.count >= count) return
    current.count = count
    setShown({ turn, count })
    finishNow.current?.()
  }, [animates, turn])

  const chars = [...(turn?.line.text ?? '')]
  const typed =
    !animates || speed === 'instant' ? chars.length : shown.turn === turn ? shown.count : 0
  return { typed: chars.slice(0, typed).join(''), rest: chars.slice(typed).join(''), skip }
}
