import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '../../components/Button'
import { ItohaRig } from './ItohaRig'
import { ITOHA_TALKS } from './talks'
import { GREETING, itohaTurn, type ItohaTurn } from './turns'
import { useSpeech } from './useSpeech'
import { scrollToShow, visibleRatio } from './view'
import './ItohaDock.css'

/** 図がこれだけ見えたら話し始め、これより隠れたら黙る（境目で行ったり来たりしないように差を付ける） */
const [APPEARS, LEAVES] = [0.8, 0.3]

/** スクロールが止まったとみなすまで */
const SETTLE_MS = 200

/** イトハが説明できる図 */
const pictures = (body: Element) => [...body.querySelectorAll<HTMLElement>('[data-itoha-shot]')]
/** いま説明している番号の枠。あいさつのときはない */
const frameOf = (body: Element | null, { id, at }: ItohaTurn) =>
  body?.querySelector(`[data-itoha-shot="${id}"] [data-at="${at}"]`)

/** 利用者が、いま説明した所を見ているか。目を離していたら、本文を勝手に動かさない */
function watches(body: Element | null, turn: ItohaTurn) {
  const frame = frameOf(body, turn)
  if (!body || !frame) return true
  return visibleRatio(frame.getBoundingClientRect(), body.getBoundingClientRect()) >= 0.5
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
    if (turn.continues && !isLast)
      onTurn(
        itohaTurn(turn.id, turn.at + 1, { continues: true, reveals: watches(body.current, turn) })
      )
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

  // スクロールが止まったら、見えている図の説明を始める。離れたら黙る
  useEffect(() => {
    const element = body.current
    if (!element || (quiet && !turn)) return
    const find = () => {
      const view = element.getBoundingClientRect()
      const shown = pictures(element).map((picture) => ({
        id: picture.dataset.itohaShot!,
        ratio: visibleRatio(picture.getBoundingClientRect(), view)
      }))
      if (turn && shown.some(({ id, ratio }) => id === turn.id && ratio >= LEAVES)) return
      const next = quiet ? undefined : shown.find(({ ratio }) => ratio >= APPEARS)
      if (!next) {
        if (turn) onTurn(null)
        return
      }
      // 一度説明した図では、あいさつだけにして、続きは押されるまで待つ
      onTurn(itohaTurn(next.id, GREETING, { continues: animates && !heard.current.has(next.id) }))
      heard.current.add(next.id)
    }
    let timer = setTimeout(find, SETTLE_MS)
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(find, SETTLE_MS)
    }
    element.addEventListener('scroll', wait, { passive: true })
    return () => {
      clearTimeout(timer)
      element.removeEventListener('scroll', wait)
    }
  }, [animates, body, onTurn, quiet, turn])

  // 姿と目線。話し終えたら喜ぶ（あいさつの後は、そのまま待つ）
  useEffect(() => {
    const frame = turn && frameOf(body.current, turn)
    rig.current?.look(finished ? null : (frame ?? null))
    rig.current?.act(!turn ? 'talk' : finished && turn.at !== GREETING ? 'joy' : turn.line.pose)
  }, [animates, body, finished, turn])

  // 説明している所が見えるまで動かす
  useEffect(() => {
    const element = body.current
    const frame = turn?.reveals && frameOf(element, turn)
    if (!element || !frame) return
    const top = scrollToShow(
      frame.parentElement!.getBoundingClientRect(),
      frame.getBoundingClientRect(),
      element.getBoundingClientRect()
    )
    if (top !== 0) element.scrollBy?.({ top, behavior: animates ? 'smooth' : 'auto' })
  }, [animates, body, turn])

  /** 話しているときは黙る。黙っているときは話す。説明できる図が見えていなければ、次の図まで連れていく */
  const toggle = () => {
    setQuiet(turn !== null)
    if (turn) {
      onTurn(null)
      return
    }
    heard.current.clear()
    const element = body.current
    if (!element) return
    const view = element.getBoundingClientRect()
    const all = pictures(element)
    if (all.some((picture) => visibleRatio(picture.getBoundingClientRect(), view) >= APPEARS))
      return
    const next =
      all.find((picture) => picture.getBoundingClientRect().bottom > view.bottom) ?? all[0]
    next?.scrollIntoView?.({ block: 'nearest', behavior: animates ? 'smooth' : 'auto' })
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
            onClick={() =>
              onTurn(
                itohaTurn(turn.id, isLast ? 0 : turn.at + 1, { continues: true, reveals: true })
              )
            }
          >
            {isLast ? 'もう一度' : '次へ'}
          </Button>
        </>
      )}
    </div>
  )
}
