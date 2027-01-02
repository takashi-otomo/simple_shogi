import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { GuideSpeed } from '../../application/ports/guideHelper'
import type { Helper } from './helpers'
import { pop } from './pop'
import { SpeechControls } from './SpeechControls'
import { GREETING, helloTurn, helperTurn, TURN_IN_MS, TURN_OUT_MS, type HelperTurn } from './turns'
import type { HelperRig } from './types'
import { useSpeech } from './useSpeech'
import { scrollToShow, visibleRatio } from './view'
import './HelperDock.css'

/** 図がこれだけ見えたら話し始め、これより隠れたら黙る（境目で行ったり来たりしないように差を付ける） */
const [APPEARS, LEAVES] = [0.8, 0.3]

/** スクロールが止まったとみなすまで */
const SETTLE_MS = 200

/** 案内役が説明できる図 */
const pictures = (body: Element) => [...body.querySelectorAll<HTMLElement>('[data-helper-shot]')]
/** いま説明している番号の枠。あいさつと名乗りのときはない */
const frameOf = (body: Element | null, { id, at }: HelperTurn) =>
  id === null
    ? null
    : body?.querySelector<HTMLElement>(`[data-helper-shot="${id}"] [data-at="${at}"]`)

/** 利用者が、いま説明した所を見ているか。目を離していたら、本文を勝手に動かさない */
function watches(body: Element | null, turn: HelperTurn) {
  const frame = frameOf(body, turn)
  if (!body || !frame) return true
  return visibleRatio(frame.getBoundingClientRect(), body.getBoundingClientRect()) >= 0.5
}

/** 再生している動画。声と案内役の説明が重ならないようにする */
const playingVideos = (body: Element | null) =>
  [...(body?.querySelectorAll('video') ?? [])].filter(({ paused }) => !paused)

/** 休んだまま開いてから、呼び戻す所を知らせるまで */
const HINT_DELAY_MS = 600

/** 8 枚の歯の歯車 */
const GEAR =
  'M10.3 3h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8zM15 13.6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'

/** いつも左下にいる案内役。説明できる図が見えたら話し始め、離れたら黙る */
export function HelperDock({
  helper,
  other,
  onChange,
  beside,
  resting,
  onRest,
  body,
  stops,
  animates,
  speed,
  held,
  onSettings,
  turn,
  onTurn
}: {
  helper: Helper
  /** 交代する相手 */
  other: Helper
  /** 案内役を交代する */
  onChange: (helper: Helper) => void
  /** 全身の案内役が、ダイアログの外に立つか。ずっと立ったままになる */
  beside: boolean
  /** 休んでいるか。影だけになり、図が見えても話さない */
  resting: boolean
  onRest: (resting: boolean) => void
  body: RefObject<HTMLElement | null>
  /** 説明できる図と、その題名。本文に出ている順 */
  stops: readonly { id: string; title: string }[]
  animates: boolean
  /** 文字の速さ */
  speed: GuideSpeed
  /** 設定を開いている間など、説明を待たせるか */
  held: boolean
  onSettings: () => void
  turn: HelperTurn | null
  onTurn: (turn: HelperTurn | null) => void
}) {
  const [spokenTurn, setSpokenTurn] = useState<HelperTurn | null>(null)
  /** 止めた説明。ほかの説明に移ったら、止めていないことになる */
  const [pausedTurn, setPausedTurn] = useState<HelperTurn | null>(null)
  const [quiet, setQuiet] = useState(false)
  const [turning, setTurning] = useState<'out' | 'in' | null>(null)
  const turnTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rig = useRef<HelperRig | null>(null)
  const heard = useRef(new Set<string>())
  const finished = turn !== null && spokenTurn === turn
  const points = turn && turn.id !== null ? helper.talks[turn.id].points : []
  const isLast = turn !== null && turn.id !== null && turn.at === points.length - 1
  const stop = turn?.id ? stops.findIndex(({ id }) => id === turn.id) : -1
  const following = stop < 0 ? undefined : stops[stop + 1]
  const preceding = stops[stop - 1]
  const paused = turn !== null && pausedTurn === turn
  const flows = animates && speed !== 'instant'
  /** 図の説明がひととおり済んだか。動かさないときは、全文がはじめから出ている */
  const done = isLast && (finished || !animates)
  /** 次の図へ進むのを促しているか */
  const prompts = done && following !== undefined
  // ダイアログの中で立つと目次や図に重なるので、名乗る間だけにする
  const stands =
    helper.stands === true && (beside || (turn !== null && turn.id === null && !finished))
  const aheadId = useId()
  const dock = useRef<HTMLDivElement>(null)
  const powerId = useId()
  const power = useRef<SVGSVGElement>(null)
  const gear = useRef<SVGSVGElement>(null)
  const openedResting = useRef(resting)

  // 話し始めるより先に、いまの案内役を動かせるようにしておく
  useEffect(() => {
    if (resting) return
    const created = helper.createRig(canvas.current!, animates)
    rig.current = created
    return () => {
      created.destroy()
      rig.current = null
    }
  }, [animates, helper, resting])

  // すぐ出せるように、次に出る人（交代する相手。休んでいるときは本人）の絵を読んでおく。読めなければ、出すときに読み直す。大きな絵は、選んだときに読む
  const coming = resting ? helper : other
  useEffect(() => {
    if (!coming.heavy) void coming.preload().catch(() => {})
  }, [coming])
  useEffect(() => () => clearTimeout(turnTimer.current), [])

  // 休んだまま開いたら、呼び戻す所を 1 回だけ知らせる
  useEffect(() => {
    if (!animates || !openedResting.current) return
    const hint = pop(power.current, { delay: HINT_DELAY_MS })
    return () => hint?.cancel()
  }, [animates])

  /** いま見えている、説明できる図の id */
  const shownPicture = () => {
    const element = body.current
    if (!element) return undefined
    const view = element.getBoundingClientRect()
    return pictures(element).find(
      (picture) => visibleRatio(picture.getBoundingClientRect(), view) >= APPEARS
    )?.dataset.helperShot
  }

  const speakAt = (id: string, at: number, reveals: boolean) => {
    heard.current.add(id)
    onTurn(helperTurn(helper, id, at, { continues: true, reveals }))
  }

  const onSpoken = () => {
    if (!turn) return
    // 一度に出すときは、読む速さが分からないので、押されるまで待つ
    if (!flows) return setSpokenTurn(turn)
    // 名乗ったあと、図が見えていれば、その説明に入る
    const shown = turn.id === null ? shownPicture() : undefined
    if (shown) speakAt(shown, 0, true)
    else if (turn.id !== null && turn.continues && !isLast)
      speakAt(turn.id, turn.at + 1, watches(body.current, turn))
    else setSpokenTurn(turn)
  }
  const {
    typed,
    rest: untyped,
    skip
  } = useSpeech(turn, {
    animates,
    speed,
    held: held || paused,
    rig,
    onSpoken
  })

  // スクロールが止まったら、見えている図の説明を始める。離れたら黙る
  useEffect(() => {
    const element = body.current
    if (!element || resting || (quiet && !turn)) return
    // 名乗り終えるまでは、スクロールしても途中で切らない
    const saysHello = turn?.id === null
    if (saysHello && animates && !finished) return
    const find = () => {
      if (playingVideos(element).length > 0) return
      const view = element.getBoundingClientRect()
      const shown = pictures(element).map((picture) => ({
        id: picture.dataset.helperShot!,
        ratio: visibleRatio(picture.getBoundingClientRect(), view)
      }))
      if (turn && shown.some(({ id, ratio }) => id === turn.id && ratio >= LEAVES)) return
      const next = quiet ? undefined : shown.find(({ ratio }) => ratio >= APPEARS)
      if (!next) {
        if (turn) onTurn(null)
        return
      }
      // 一度説明した図では、あいさつだけにして、続きは押されるまで待つ
      onTurn(
        helperTurn(helper, next.id, GREETING, {
          continues: animates && !heard.current.has(next.id)
        })
      )
      heard.current.add(next.id)
    }
    // 名乗ったあとは、本文を動かすまで待つ
    let timer = saysHello ? undefined : setTimeout(find, SETTLE_MS)
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(find, SETTLE_MS)
    }
    element.addEventListener('scroll', wait, { passive: true })
    // 動画の知らせは親へ伝わらないので、capture で受ける。最後まで見終えたときも pause が届く
    element.addEventListener('pause', wait, true)
    return () => {
      clearTimeout(timer)
      element.removeEventListener('scroll', wait)
      element.removeEventListener('pause', wait, true)
    }
  }, [animates, body, finished, helper, onTurn, quiet, resting, turn])

  // 動画を再生したら黙る。説明を頼まれたら、動画を止める
  useEffect(() => {
    const element = body.current
    const hush = () => onTurn(null)
    element?.addEventListener('play', hush, true)
    return () => element?.removeEventListener('play', hush, true)
  }, [body, onTurn])
  useEffect(() => {
    if (turn) playingVideos(body.current).forEach((video) => video.pause())
  }, [body, turn])

  // 指す・手を振るより先に、立つか枠に戻るかを決める
  useEffect(() => rig.current?.stand?.(stands), [animates, helper, resting, stands])

  // 姿と目線。話し終えたら喜ぶ（あいさつの後は、そのまま待つ）
  useEffect(() => {
    const frame = turn && frameOf(body.current, turn)
    // 図の説明が済んだら、次に押す所を見る
    const next = prompts ? dock.current?.querySelector('.speech-controls__next') : null
    rig.current?.look((finished ? next : frame) ?? null)
    rig.current?.act(
      !turn
        ? 'talk'
        : finished && (turn.id === null || turn.at !== GREETING)
          ? 'joy'
          : turn.line.pose
    )
  }, [animates, body, finished, helper, prompts, turn])

  // 説明している所が見えるまで動かす
  useEffect(() => {
    const element = body.current
    const frame = turn?.reveals && frameOf(element, turn)
    if (!element || !frame) return
    const line = frame.closest('figure')!.querySelector(`[data-legend="${turn.at}"]`)!
    const view = element.getBoundingClientRect()
    const picture = frame.parentElement!.getBoundingClientRect()
    // 枠は前の番号の所から滑ってくるので、いま見えている位置ではなく、行き先の位置を使う
    const at = (value: string) => (parseFloat(value) / 100) * picture.height
    const frameTop = picture.top + at(frame.style.top)
    const height = at(frame.style.height)
    // 本文の上に留まる見出しの分は、見えないものとして扱う
    const title = frame.closest('.guide__step')?.querySelector('h4')?.offsetHeight ?? 0
    const top = scrollToShow(
      {
        picture,
        frame: { top: frameTop, bottom: frameTop + height, height },
        line: line.getBoundingClientRect(),
        legend: line.closest('ul')!.getBoundingClientRect()
      },
      { top: view.top + title, bottom: view.bottom, height: view.height - title }
    )
    if (top !== 0) element.scrollBy?.({ top, behavior: animates ? 'smooth' : 'auto' })
  }, [animates, body, turn])

  const bring = (picture: HTMLElement | null | undefined) =>
    picture?.scrollIntoView?.({ block: 'nearest', behavior: animates ? 'smooth' : 'auto' })

  /** 見えている図の説明を始める。見えていなければ、次の図まで連れていく */
  const guide = () => {
    setQuiet(false)
    onTurn(null)
    heard.current.clear()
    const element = body.current
    if (!element || shownPicture()) return
    const { bottom } = element.getBoundingClientRect()
    const all = pictures(element)
    bring(all.find((picture) => picture.getBoundingClientRect().bottom > bottom) ?? all[0])
  }

  /** 話しているときは黙る。黙っているときは話す */
  const toggle = () => {
    if (!turn) return guide()
    setQuiet(true)
    onTurn(null)
  }

  const swap = () => {
    setQuiet(false)
    heard.current.clear()
    onChange(other)
    onTurn(helloTurn(other))
  }

  /** どんでん返しで交代する。壁が真横を向いて絵が見えない間に、人を入れ替える */
  const change = () => {
    if (turning) return
    if (!animates) return swap()
    rig.current?.leave?.()
    setTurning('out')
    turnTimer.current = setTimeout(() => {
      swap()
      setTurning('in')
      turnTimer.current = setTimeout(() => setTurning(null), TURN_IN_MS)
    }, TURN_OUT_MS)
  }

  /** 休ませる。描画も止め、影だけを残す */
  const rest = () => {
    clearTimeout(turnTimer.current)
    setTurning(null)
    onTurn(null)
    onRest(true)
    if (animates) pop(power.current)
  }

  /** 呼び戻す。名乗ってから、図が見えていれば説明に入る */
  const wake = () => {
    setQuiet(false)
    heard.current.clear()
    onRest(false)
    if (animates) pop(power.current)
    onTurn(helloTurn(helper))
  }

  const goNext = () => {
    const id = turn?.id ?? shownPicture()
    if (!turn || !id) return guide()
    if (!isLast) return speakAt(id, turn.id === null ? 0 : turn.at + 1, true)
    // 図の最後まで来たら、次の図へ。最後の図からは、最初の図へ戻る
    const next = (following ?? stops[0]).id
    bring(body.current?.querySelector<HTMLElement>(`[data-helper-shot="${next}"]`))
    speakAt(next, GREETING, false)
  }

  /** 1 つ前の説明へ。図のはじめからは、前の図の最後へ戻る */
  const goBack = () => {
    if (!turn || turn.id === null) return
    if (turn.at !== GREETING) speakAt(turn.id, turn.at - 1, true)
    else if (preceding) speakAt(preceding.id, helper.talks[preceding.id].points.length - 1, true)
  }
  const canGoBack =
    turn !== null && turn.id !== null && (turn.at !== GREETING || preceding !== undefined)

  return (
    <div
      ref={dock}
      className="helper-dock"
      data-helper={helper.id}
      data-talking={turn !== null}
      data-animates={animates}
      data-resting={resting}
      data-stands={helper.stands && (stands ? 'up' : 'in')}
      data-beside={(beside && !resting) || undefined}
    >
      <div
        className="helper-dock__stage"
        data-turning={turning ?? undefined}
        style={
          { '--turn-out': `${TURN_OUT_MS}ms`, '--turn-in': `${TURN_IN_MS}ms` } as CSSProperties
        }
      >
        <button
          type="button"
          className="helper-dock__portrait"
          // 休んでいる間は、電源の印と同じ働きになる。読み上げとキーボードには、印だけを出す
          aria-hidden={resting || undefined}
          tabIndex={resting ? -1 : undefined}
          aria-label={
            resting
              ? '案内役を呼ぶ'
              : turn
                ? `${helper.name}の説明を閉じる`
                : `${helper.name}に説明してもらう`
          }
          onClick={resting ? wake : toggle}
        >
          {/* 案内役は交代できるので、だれの影とも分からない形にする */}
          <svg className="helper-dock__shade" viewBox="0 0 444 426" aria-hidden="true">
            <circle cx="222" cy="150" r="104" />
            <path d="M42 426c0-96 74-150 180-150s180 54 180 150z" />
          </svg>
          {/* 交代したら、前の人の描画が残らないように canvas ごと作り直す */}
          {!resting && <canvas key={`${helper.id}-${animates}`} ref={canvas} aria-hidden="true" />}
        </button>
        {!resting && (
          <>
            <button
              type="button"
              className="helper-dock__change"
              aria-label={`案内役を${other.name}に交代`}
              title={`${other.name}に交代`}
              onClick={change}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4.5 10a8 8 0 0 1 14-3.3L20 8.5M20 4v4.5h-4.5M19.5 14a8 8 0 0 1-14 3.3L4 15.5M4 20v-4.5h4.5" />
              </svg>
            </button>
            <button
              type="button"
              className="helper-dock__settings"
              aria-label="案内役の設定"
              title="案内役の設定"
              onClick={() => {
                onSettings()
                if (animates) pop(gear.current)
              }}
            >
              <svg ref={gear} viewBox="0 0 24 24" aria-hidden="true">
                <path d={GEAR} />
              </svg>
            </button>
          </>
        )}
        {/* 休んでいる間も同じ場所に残し、同じ印で戻せるようにする */}
        <button
          type="button"
          id={powerId}
          className="helper-dock__rest"
          aria-label={resting ? '案内役を呼ぶ' : '案内役を休ませる'}
          title={resting ? '案内役を呼ぶ' : '案内役を休ませる'}
          onClick={resting ? wake : rest}
        >
          <svg ref={power} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5v8M7 6.6a7.5 7.5 0 1 0 10 0" />
          </svg>
        </button>
      </div>
      {resting && (
        <label className="helper-dock__call" htmlFor={powerId}>
          案内役を呼ぶ
        </label>
      )}
      {turn && (
        <>
          <div
            className="helper-dock__bubble"
            role="group"
            aria-label={`${helper.name}の説明`}
            data-speaking={!finished && !paused && !held}
            data-prompts={prompts}
            // 促している間は、どこを押しても進めるようにする。キーボードと読み上げには「次へ」がある
            onClick={prompts ? goNext : skip}
          >
            <svg
              className="helper-dock__tail"
              viewBox="0 0 40 24"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M40 2 1 9l39 13" />
            </svg>
            <span className="helper-dock__tags">
              <span className="helper-dock__name" aria-hidden="true">
                {helper.name}
                <i />
                <i />
                <i />
              </span>
              {done && (
                <span className="helper-dock__ahead" id={aheadId}>
                  {following ? (
                    <>
                      次は<b>{following.title}</b>
                    </>
                  ) : (
                    '説明は、これで全部です'
                  )}
                </span>
              )}
            </span>
            <p className="helper-dock__spoken" aria-live="polite">
              {turn.line.text}
            </p>
            <p aria-hidden="true">
              <span>{typed}</span>
              <span className="helper-dock__hidden">{untyped}</span>
            </p>
          </div>
          <SpeechControls
            animates={animates}
            canGoBack={canGoBack}
            canPause={flows && !finished}
            paused={paused}
            toFirst={isLast && !following}
            waits={finished && turn.id !== null}
            prompts={prompts}
            aheadId={done ? aheadId : undefined}
            onBack={goBack}
            onPause={() => setPausedTurn(paused ? null : turn)}
            onNext={goNext}
          />
        </>
      )}
    </div>
  )
}
