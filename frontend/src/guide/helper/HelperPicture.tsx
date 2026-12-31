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
  onPick: (at: number) => void
}) {
  return (
    <figure className="guide__figure helper-shot" data-animates={animates}>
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
          />
        ))}
      </div>
      <figcaption>
        <ul className="guide__legend">
          {shot.highlights.map((h, i) => (
            <li key={h.label}>
              <button
                type="button"
                className="helper-shot__legend"
                aria-current={lit === i ? 'true' : undefined}
                onClick={() => onPick(i)}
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
