import { useEffect, useRef } from 'react'
import { pop } from './pop'
import './SpeechControls.css'

/** 弾むときに、進む向きへ寄せる幅（px） */
const SHIFT = 5

/**
 * 説明の「前へ」「止める／続ける」「次へ」。幅を取らないよう、文字を出さずに印だけを置く。
 * 声は出ないので、音の出る動画と取り違えないよう、再生の三角は使わず、吹き出しの形にする
 */
export function SpeechControls({
  animates,
  canGoBack,
  canPause,
  paused,
  toFirst,
  waits,
  prompts,
  aheadId,
  onBack,
  onPause,
  onNext
}: {
  animates: boolean
  canGoBack: boolean
  canPause: boolean
  paused: boolean
  /** 最後の説明まで来ていて、次は最初の図へ戻るか */
  toFirst: boolean
  /** 話し終えて、「次へ」を押されるのを待っているか */
  waits: boolean
  /** 図の説明が済んで、次の図へ進むのを促すか。使わない「止める」の場所まで「次へ」を広げ、言葉を添える */
  prompts: boolean
  /** 行き先を書いた札の id */
  aheadId?: string
  onBack: () => void
  onPause: () => void
  onNext: () => void
}) {
  const back = useRef<SVGSVGElement>(null)
  const bubble = useRef<SVGSVGElement>(null)
  const next = useRef<SVGSVGElement>(null)

  // 待っている間は自分からは進まないので、押す所を 1 回だけ知らせる
  useEffect(() => {
    if (!animates || !waits || toFirst) return
    const hint = pop(next.current, { shift: [SHIFT, 0] })
    return () => hint?.cancel()
  }, [animates, toFirst, waits])

  const press = (mark: SVGSVGElement | null, shift: readonly [number, number], run: () => void) => {
    run()
    if (animates) pop(mark, { shift })
  }
  const pauseLabel = paused ? '続ける' : '止める'
  const nextLabel = toFirst ? '最初の図へ' : '次へ'

  return (
    <div className="speech-controls" data-prompts={prompts}>
      <button
        type="button"
        aria-label="前へ"
        title="前へ"
        disabled={!canGoBack}
        onClick={() => press(back.current, [-SHIFT, 0], onBack)}
      >
        <svg ref={back} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14.5 5.5 8 12l6.5 6.5" />
        </svg>
      </button>
      <button
        type="button"
        className="speech-controls__pause"
        aria-label={pauseLabel}
        title={pauseLabel}
        data-paused={paused}
        disabled={!canPause}
        aria-hidden={prompts || undefined}
        onClick={() => press(bubble.current, [0, 0], onPause)}
      >
        <svg ref={bubble} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3.8h14A1.7 1.7 0 0 1 20.7 5.5v9.2a1.7 1.7 0 0 1-1.7 1.7h-7L7.6 20v-3.6H5a1.7 1.7 0 0 1-1.7-1.7V5.5A1.7 1.7 0 0 1 5 3.8z" />
          {/* 止めると、2 本の線が縮んで開き、間の点と合わせて「…」になる */}
          <path className="speech-controls__bar" pathLength="1" d="M10 7.4v5.4" />
          <path className="speech-controls__bar" pathLength="1" d="M14 7.4v5.4" />
          <circle cx="12" cy="10.1" r="1.25" />
        </svg>
      </button>
      <button
        type="button"
        className="speech-controls__next"
        aria-label={nextLabel}
        aria-describedby={aheadId}
        title={nextLabel}
        onClick={() => press(next.current, toFirst ? [0, -SHIFT] : [SHIFT, 0], onNext)}
      >
        {prompts && <span>次へ</span>}
        <svg ref={next} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={toFirst ? 'M5.5 4.5h13M12 20V9M6.5 14.2 12 8.7l5.5 5.5' : 'M9.5 5.5 16 12l-6.5 6.5'}
          />
        </svg>
      </button>
    </div>
  )
}
