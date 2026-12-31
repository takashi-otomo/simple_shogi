import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '../../components/Button'
import { ItohaRig } from './ItohaRig'
import { ITOHA_TALKS, type ItohaLine } from './talks'
import { useSpeech } from './useSpeech'
import './ItohaDock.css'

const GREETING = -1
/** 図がこれだけ見えたら話し始め、これより隠れたら黙る（境目で行ったり来たりしないように差を付ける） */
const [APPEARS, LEAVES] = [0.8, 0.3]

export interface ItohaTurn {
  /** 図の id */
  id: string
  at: number
  line: ItohaLine
  continues: boolean
  reveals: boolean
}
export const itohaTurn = (id: string, at: number, continues: boolean, reveals: boolean) => ({
  id,
  at,
  line: at === GREETING ? ITOHA_TALKS[id].greeting : ITOHA_TALKS[id].points[at],
  continues,
  reveals
})

/** 図が、本文の枠にどれだけ見えているか。枠より大きい図は、枠を埋めていれば 1 */
function visibleRatio(picture: Element, body: Element) {
  const [p, b] = [picture.getBoundingClientRect(), body.getBoundingClientRect()]
  const height = Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top)
  return Math.max(0, height) / Math.max(1, Math.min(p.height, b.height))
}

/** いつも左下にいるイトハ。説明できる図が見えたら話し始め、離れたら黙る */
export function ItohaDock({
  body,
  animates,
  turn,
  onTurn
}: {
  body: RefObject<HTMLElement | null>
  animates: boolean
  turn: ItohaTurn | null
  onTurn: (turn: ItohaTurn | null) => void
}) {
  const [spokenTurn, setSpokenTurn] = useState<ItohaTurn | null>(null)
  const [quiet, setQuiet] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rig = useRef<ItohaRig | null>(null)
  const heard = useRef(new Set<string>())
  const finished = turn !== null && spokenTurn === turn
  const points = turn ? ITOHA_TALKS[turn.id].points : []
  const isLast = turn !== null && turn.at === points.length - 1

  const { typed, skip } = useSpeech(turn, animates, rig, () => {
    if (!turn) return
    if (turn.continues && !isLast) onTurn(itohaTurn(turn.id, turn.at + 1, true, false))
    else setSpokenTurn(turn)
  })

  useEffect(() => {
    const created = new ItohaRig(canvas.current!, animates)
    rig.current = created
    return () => {
      created.destroy()
      rig.current = null
    }
  }, [animates])

  // スクロールが止まったときに、見えている図を探す
  useEffect(() => {
    const element = body.current
    if (!element) return
    const find = () => {
      const pictures = [...element.querySelectorAll<HTMLElement>('[data-itoha-shot]')]
      const ratio = (id: string) => {
        const picture = pictures.find((p) => p.dataset.itohaShot === id)
        return picture ? visibleRatio(picture, element) : 0
      }
      if (turn && ratio(turn.id) >= LEAVES) return
      const next = pictures.map((p) => p.dataset.itohaShot!).find((id) => ratio(id) >= APPEARS)
      if (quiet || !next) {
        if (turn) onTurn(null)
        return
      }
      const again = heard.current.has(next)
      heard.current.add(next)
      // 一度聞いた図では、勝手に話し直さず、最後のせりふとボタンだけを出す
      const started = itohaTurn(next, GREETING, animates && !again, false)
      onTurn(started)
    }
    let timer = setTimeout(find, 300)
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(find, 180)
    }
    element.addEventListener('scroll', wait, { passive: true })
    return () => {
      clearTimeout(timer)
      element.removeEventListener('scroll', wait)
    }
  }, [animates, body, onTurn, quiet, turn])

  // 押したときだけ、説明している所が見えるまで動かす
  useEffect(() => {
    const element = body.current
    const picture = turn && element?.querySelector(`[data-itoha-shot="${turn.id}"]`)
    const frame = picture?.querySelector(`[data-at="${turn?.at}"]`) ?? null
    rig.current?.look(finished ? null : frame)
    rig.current?.act(!turn ? 'talk' : finished && turn.at !== GREETING ? 'joy' : turn.line.pose)
    if (!turn?.reveals || !element || !picture || !frame) return
    const view = element.getBoundingClientRect()
    const [p, f] = [picture.getBoundingClientRect(), frame.getBoundingClientRect()]
    const fits = p.height <= view.height
    const [top, bottom] = fits
      ? [p.top - view.top, p.bottom - view.bottom]
      : [f.top - view.top - 14, f.bottom - view.bottom + 14]
    const by = top < 0 ? top : bottom > 0 ? Math.min(top, bottom) : 0
    if (by !== 0) element.scrollBy?.({ top: by, behavior: animates ? 'smooth' : 'auto' })
  }, [animates, body, finished, turn])

  const toggle = () => {
    if (turn) onTurn(null)
    setQuiet(turn !== null)
    heard.current.clear()
  }

  return (
    <div className="itoha-dock" data-talking={turn !== null} data-animates={animates}>
      <button
        type="button"
        className="itoha-dock__portrait"
        aria-label={turn ? 'イトハの説明を閉じる' : 'イトハに説明してもらう'}
        onClick={toggle}
      >
        <canvas ref={canvas} aria-hidden="true" />
      </button>
      {turn && (
        <>
          <div className="itoha-dock__bubble" role="group" aria-label="イトハの説明" onClick={skip}>
            <p className="itoha-dock__spoken" aria-live="polite">
              {turn.line.text}
            </p>
            <p aria-hidden="true">
              <span>{turn.line.text.slice(0, typed)}</span>
              <span className="itoha-dock__hidden">{turn.line.text.slice(typed)}</span>
            </p>
          </div>
          <Button
            className="itoha-dock__next"
            onClick={() => onTurn(itohaTurn(turn.id, isLast ? 0 : turn.at + 1, true, true))}
          >
            {isLast ? 'もう一度' : '次へ'}
          </Button>
        </>
      )}
    </div>
  )
}
