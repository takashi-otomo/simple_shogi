import { GUIDE_IMAGE_URL_BASE } from '../config'
import { circledNumber } from '../format'
import type { GuideShot } from '../types'
import type { ItohaTalk, ShotFrame } from './talks'
import './ItohaPicture.css'

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`
/** 図は、撮影の画面（1440×900）の写し */
const frameStyle = ({ x, y, width, height }: ShotFrame) => ({
  left: percent(x, 1440),
  top: percent(y, 900),
  width: percent(width, 1440),
  height: percent(height, 900)
})

/** イトハが説明する図。話している番号の枠と凡例を強調する */
export function ItohaPicture({
  shot,
  talk,
  animates,
  lit,
  onPick
}: {
  shot: GuideShot
  talk: ItohaTalk
  animates: boolean
  lit: number
  onPick: (at: number) => void
}) {
  return (
    <figure className="guide__figure itoha-shot" data-animates={animates}>
      <div className="itoha-shot__picture" data-itoha-shot={shot.id}>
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
                className="itoha-shot__legend"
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
