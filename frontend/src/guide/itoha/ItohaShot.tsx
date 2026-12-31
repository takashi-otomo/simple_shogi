import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { GUIDE_IMAGE_URL_BASE } from '../config'
import { circledNumber } from '../format'
import type { GuideShot } from '../types'
import { ItohaRig } from './ItohaRig'
import type { ItohaTalk, ShotFrame } from './talks'
import { revealOffset } from './revealOffset'
import { speechSeconds } from './visemes'
import './ItohaShot.css'

/** 図の大きさ（撮影の画面と同じ） */
const [SHOT_WIDTH, SHOT_HEIGHT] = [1440, 900]
/** 話し終えてから、次の番号へ進むまで */
const AFTER_LINE_MS = 900
const GREETING = -1

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`
const frameStyle = ({ x, y, width, height }: ShotFrame) => ({
  left: percent(x, SHOT_WIDTH),
  top: percent(y, SHOT_HEIGHT),
  width: percent(width, SHOT_WIDTH),
  height: percent(height, SHOT_HEIGHT)
})

/** 文字を出すときの、1 文字の重み。句読点で少し休む */
const weight = (char: string) => (char === '、' ? 3 : char === '。' ? 5 : 1)

/** 図と、図の番号を順に説明するイトハ */
export function ItohaShot({
  shot,
  talk,
  animates
}: {
  shot: GuideShot
  talk: ItohaTalk
  animates: boolean
}) {
  /** 話している番号。同じ番号をもう一度話すときも、新しいオブジェクトにする */
  const [turn, setTurn] = useState({ at: GREETING, continues: false, reveals: false })
  const [finished, setFinished] = useState(false)
  const line = turn.at === GREETING ? talk.greeting : talk.points[turn.at]
  /** あいさつは、見えるまで待つ */
  const [greets, setGreets] = useState(false)
  const waitsToBeSeen = animates && typeof IntersectionObserver !== 'undefined'
  const [typed, setTyped] = useState(waitsToBeSeen ? 0 : talk.greeting.text.length)

  const figure = useRef<HTMLElement>(null)
  const picture = useRef<HTMLDivElement>(null)
  const guide = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frames = useRef<(HTMLElement | null)[]>([])
  const rig = useRef<ItohaRig | null>(null)
  const skip = useRef<(() => void) | null>(null)

  useEffect(() => {
    const created = new ItohaRig(canvas.current!, animates)
    rig.current = created
    return () => {
      created.destroy()
      rig.current = null
    }
  }, [animates])

  useEffect(() => {
    if (!waitsToBeSeen) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setGreets(true)
      },
      { threshold: 0.6 }
    )
    observer.observe(guide.current!)
    return () => observer.disconnect()
  }, [waitsToBeSeen])

  // 押したときだけ、図と説明が一緒に見える所まで動かす。自動で進むときは、利用者のスクロールを邪魔しない
  useEffect(() => {
    if (!turn.reveals) return
    const body = figure.current?.closest('.guide__body')
    const frame = frames.current[turn.at]
    if (!body || !frame) return
    const view = body.getBoundingClientRect()
    const above = (element: Element, margin: number) =>
      element.getBoundingClientRect().top - view.top - margin
    const below = (element: Element) => element.getBoundingClientRect().bottom - view.bottom + 12
    const top = revealOffset({
      picture: above(picture.current!, 0),
      frame: above(frame, 14),
      bubble: below(bubble.current!),
      guide: below(guide.current!)
    })
    if (top !== 0) body.scrollBy?.({ top, behavior: animates ? 'smooth' : 'auto' })
  }, [animates, turn])

  const lit = finished ? GREETING : turn.at

  // 姿と目線。話し終えたら喜ぶ（あいさつの後は、ふつうに戻る）
  useEffect(() => {
    rig.current?.act(!finished ? line.pose : turn.at === GREETING ? 'talk' : 'joy')
    rig.current?.look(lit === GREETING ? null : frames.current[lit])
  }, [line, lit, finished, turn])

  // 口と文字。1 文字ずつ出し、話し終えたら次の番号へ進む
  useEffect(() => {
    if (!animates || (turn.at === GREETING && !greets)) return
    const { text, yomi } = line
    const chars = [...text]
    const msPerWeight =
      (speechSeconds(yomi) * 1000) / chars.reduce((sum, char) => sum + weight(char), 0)
    let timer: ReturnType<typeof setTimeout>
    let count = 0
    const finish = () => {
      skip.current = null
      timer = setTimeout(() => {
        if (turn.continues && turn.at + 1 < talk.points.length) {
          setTyped(0)
          setTurn({ at: turn.at + 1, continues: true, reveals: false })
        } else setFinished(true)
      }, AFTER_LINE_MS)
    }
    const type = () => {
      const char = chars[count++]
      setTyped(chars.slice(0, count).join('').length)
      if (count < chars.length) timer = setTimeout(type, msPerWeight * weight(char))
      else finish()
    }
    timer = setTimeout(type, msPerWeight)
    skip.current = () => {
      clearTimeout(timer)
      rig.current?.hush()
      setTyped(text.length)
      finish()
    }
    rig.current?.speak(yomi)
    return () => {
      clearTimeout(timer)
      skip.current = null
      rig.current?.hush()
    }
  }, [animates, greets, line, talk, turn])

  const play = (at: number, continues: boolean) => {
    setFinished(false)
    setTyped(animates ? 0 : talk.points[at].text.length)
    setTurn({ at, continues, reveals: true })
  }

  const isLast = turn.at === talk.points.length - 1
  return (
    <figure className="guide__figure itoha-shot" data-animates={animates} ref={figure}>
      <div className="itoha-shot__picture" ref={picture}>
        <img
          className="guide__image"
          src={`${GUIDE_IMAGE_URL_BASE}/${shot.id}.png`}
          alt={shot.alt}
          loading="lazy"
        />
        {talk.points.map(({ frame }, i) => (
          <span
            key={i}
            className="itoha-shot__frame"
            style={frameStyle(frame)}
            data-lit={lit === i}
            aria-hidden="true"
            ref={(element) => {
              frames.current[i] = element
            }}
          />
        ))}
      </div>
      <div className="itoha-talk" ref={guide}>
        <div className="itoha-talk__portrait" aria-hidden="true">
          <canvas ref={canvas} />
        </div>
        <div className="itoha-talk__column">
          {/* 押すと全文が出る。キーボードでは「次へ」で進められる */}
          <div
            className="itoha-talk__bubble"
            ref={bubble}
            role="group"
            aria-label="イトハの説明"
            onClick={() => skip.current?.()}
          >
            <strong>イトハ</strong>
            {/* 読み上げには、1 文字ずつではなく全文を渡す */}
            <p className="itoha-talk__spoken" aria-live="polite">
              {line.text}
            </p>
            <p aria-hidden="true">
              <span className="itoha-talk__shown">{line.text.slice(0, typed)}</span>
              <span className="itoha-talk__hidden">{line.text.slice(typed)}</span>
            </p>
          </div>
          <Button size="sm" onClick={() => play(isLast ? 0 : turn.at + 1, true)}>
            {turn.at === GREETING ? '▶ 順に見る' : isLast ? '↻ もう一度' : '次へ'}
          </Button>
        </div>
      </div>
      <figcaption>
        <ul className="guide__legend">
          {shot.highlights.map((h, i) => (
            <li key={h.label}>
              <button
                type="button"
                className="itoha-shot__legend"
                aria-current={lit === i ? 'true' : undefined}
                onClick={() => play(i, false)}
              >
                {`${circledNumber(h.label)} ${h.caption}`}
              </button>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}
