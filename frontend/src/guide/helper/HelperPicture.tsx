import { useLayoutEffect, useRef } from 'react'
import { GUIDE_IMAGE_URL_BASE } from '../config'
import { circledNumber } from '../format'
import type { GuideShot } from '../types'
import type { ShotFrame } from './shotFrames'
import './HelperPicture.css'

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`
/** 図は、撮影の画面（1440×900）の写し */
const frameStyle = ({ x, y, width, height }: ShotFrame) => ({
  left: percent(x, 1440),
  top: percent(y, 900),
  width: percent(width, 1440),
  height: percent(height, 900)
})

/**
 * 滑る時間（ミリ秒）。待たされたと感じない 0.4 秒に、全体を収める。
 * 行き先を少し行き過ぎてから戻り、凡例は枠より少し遅れて動き出す
 */
const SLIDE_MS = 350
const STAGGER_MS = 50
const OVERSHOOT = 'cubic-bezier(0.34, 1.28, 0.5, 1)'
/** 枠は、動いている間だけ影を濃くして、図から浮かせる */
const RING = '0 0 0 3px #fff, 0 0 0 7px var(--shu)'
const LIFTED = `${RING}, 0 14px 26px 6px rgb(0 0 0 / 45%)`
const RESTED = `${RING}, 0 0 0 0 rgb(0 0 0 / 0%)`

/** 話す番号が替わったら、枠と凡例のハイライトを、前の番号の所から滑らせる */
function useSlide(frames: readonly ShotFrame[], lit: number, animates: boolean) {
  const figure = useRef<HTMLElement>(null)
  const before = useRef(lit)
  useLayoutEffect(() => {
    const from = before.current
    before.current = lit
    if (!animates || from === lit || !frames[from] || !frames[lit]) return
    const find = (selector: string) => figure.current?.querySelector<HTMLElement>(selector)
    const frame = find(`[data-at="${lit}"]`)
    const highlight = find(`[data-legend="${lit}"] .helper-shot__highlight`)
    const [old, now] = [from, lit].map((i) => find(`[data-legend="${i}"]`))
    if (!frame?.animate || !highlight || !old || !now) return
    const slides = [
      frame.animate(
        [from, lit].map((i) => ({ ...frameStyle(frames[i]), opacity: 1 })),
        { duration: SLIDE_MS, easing: OVERSHOOT }
      ),
      frame.animate({ boxShadow: [RESTED, LIFTED, RESTED] }, { duration: SLIDE_MS }),
      highlight.animate(
        [
          { top: `${old.offsetTop - now.offsetTop}px`, height: `${old.offsetHeight}px` },
          { top: '0px', height: `${now.offsetHeight}px` }
        ],
        { duration: SLIDE_MS, delay: STAGGER_MS, easing: OVERSHOOT, fill: 'backwards' }
      )
    ]
    return () => slides.forEach((slide) => slide.cancel())
  }, [animates, frames, lit])
  return figure
}

/** 案内役が話す印。声は出さないので、スピーカーではなく吹き出しにする */
export const TalkMark = () => (
  <svg className="helper-shot__talk" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-7l-5 4v-4a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" />
    <circle cx="8" cy="10.5" r="1.4" />
    <circle cx="12" cy="10.5" r="1.4" />
    <circle cx="16" cy="10.5" r="1.4" />
  </svg>
)

/** 案内役が説明する図。話している番号の枠と凡例を強調する */
export function HelperPicture({
  shot,
  frames,
  animates,
  lit,
  onPick
}: {
  shot: GuideShot
  frames: readonly ShotFrame[]
  animates: boolean
  lit: number
  /** 凡例を押したとき。案内役が休んでいる間は渡さず、凡例をただの文にする */
  onPick?: (at: number) => void
}) {
  const figure = useSlide(frames, lit, animates)
  return (
    <figure
      ref={figure}
      className="guide__figure helper-shot"
      data-animates={animates}
      data-talks={lit >= 0}
    >
      <div className="helper-shot__picture" data-helper-shot={shot.id}>
        <img
          className="guide__image"
          src={`${GUIDE_IMAGE_URL_BASE}/${shot.id}.png`}
          alt={shot.alt}
          loading="lazy"
        />
        {frames.map((frame, i) => (
          <span
            key={i}
            className="helper-shot__frame"
            style={frameStyle(frame)}
            data-at={i}
            data-lit={lit === i}
            aria-hidden="true"
          >
            {/* 低い画面では凡例が入りきらないので、枠にも印を付ける */}
            {lit === i && <TalkMark />}
          </span>
        ))}
      </div>
      <figcaption>
        <ul className="guide__legend">
          {shot.highlights.map((h, i) => {
            const caption = `${circledNumber(h.label)} ${h.caption}`
            return (
              <li key={h.label}>
                {onPick ? (
                  <button
                    type="button"
                    className="helper-shot__legend"
                    data-legend={i}
                    aria-current={lit === i ? 'true' : undefined}
                    title="案内役が説明します"
                    onClick={() => onPick(i)}
                  >
                    {lit === i && <span className="helper-shot__highlight" aria-hidden="true" />}
                    <TalkMark />
                    <span>{caption}</span>
                  </button>
                ) : (
                  <span className="helper-shot__legend">{caption}</span>
                )}
              </li>
            )
          })}
        </ul>
      </figcaption>
    </figure>
  )
}
