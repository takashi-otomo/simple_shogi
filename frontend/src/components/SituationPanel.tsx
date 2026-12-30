import type { MouseEvent } from 'react'
import type { PositionAnalyst } from '../application/ports/positionAnalyst'
import { EVALUATION_LIMIT, keyMove, turningPoints, type GameAnalysis } from '../domain/cpu/analysis'
import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import type { Position } from '../domain/shogi/types'
import { useElementWidth } from '../hooks/useElementWidth'
import { useGameAnalysis } from '../hooks/useGameAnalysis'
import { keyMoveText, situationText } from '../presentation/situationText'
import { Button } from './Button'
import './SituationPanel.css'

export interface SituationPanelProps {
  /** 0 手目から最後までの局面 */
  positions: readonly Position[]
  handicap?: Handicap
  analysis?: GameAnalysis
  analyst: PositionAnalyst
  onAnalyzed: (analysis: GameAnalysis) => void
  /** いま見ている手数 */
  step: number
  onSelect: (step: number) => void
  /** すぐに調べ始め、いちばん大きく動いた手を説明するか */
  findsKeyMove?: boolean
}

/** 対局の再生に出す「形勢」の欄。調べる前・途中・調べた後で中身が変わる */
export function SituationPanel(props: SituationPanelProps) {
  const { positions, analysis, analyst, onAnalyzed, findsKeyMove = false } = props
  const { state, start, stop } = useGameAnalysis(
    positions,
    analyst,
    onAnalyzed,
    findsKeyMove && !analysis
  )

  return (
    <section className="situation" aria-labelledby="situation-title">
      <div className="situation__head">
        <h3 id="situation-title" className="situation__title">
          形勢
        </h3>
        {analysis && <span className="situation__note">CPU の見方です</span>}
      </div>
      {analysis ? (
        <Graph {...props} analysis={analysis} />
      ) : state.kind === 'running' ? (
        <div className="situation__body">
          <p>{`形勢を調べています（${state.done} / ${positions.length}）`}</p>
          <progress aria-label="形勢を調べた局面" max={positions.length} value={state.done} />
          <Button onClick={stop}>やめる</Button>
        </div>
      ) : (
        <div className="situation__body">
          <p role={state.kind === 'failed' ? 'alert' : undefined}>
            {state.kind === 'failed'
              ? '形勢を調べられませんでした。もう一度お試しください。'
              : 'この対局の形勢を、CPU が 1 手ずつ調べます。'}
          </p>
          <Button onClick={start}>形勢を調べる</Button>
        </div>
      )}
    </section>
  )
}

/** 幅を測るまでの仮の値。横は欄の幅に合わせて伸ばし、高さは変えない */
const INITIAL_WIDTH = 220
const HEIGHT = 96
/** 上下の端に置く印が切れないための余白 */
const PAD = 5

const yOf = (score: number) => HEIGHT / 2 - (score / EVALUATION_LIMIT) * (HEIGHT / 2 - PAD)

function Graph({
  positions,
  handicap,
  analysis: { evaluations },
  step,
  onSelect,
  findsKeyMove
}: SituationPanelProps & { analysis: GameAnalysis }) {
  const [graphRef, width] = useElementWidth<HTMLDivElement>(INITIAL_WIDTH)
  const last = evaluations.length - 1
  const xOf = (ply: number) => PAD + (last === 0 ? 0 : (ply / last) * (width - PAD * 2))
  const turns = turningPoints(evaluations, positions[0].turn)
  const current = evaluations[step]

  const selectNearest = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * width
    const ply = Math.round(((x - PAD) / (width - PAD * 2)) * last)
    onSelect(Math.min(last, Math.max(0, ply)))
  }

  return (
    <>
      {findsKeyMove && (
        <p className="situation__key" role="status">
          {keyMoveText(keyMove(evaluations, positions[0].turn))}
        </p>
      )}
      <div className="situation__graph" ref={graphRef}>
        <span className="situation__side">▲ 有利</span>
        {/* 手数の移動は、スライダー・棋譜・矢印キーでもできる */}
        <svg
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="img"
          aria-label={`形勢のグラフ。上が${sideTitle('sente', handicap)}の有利、下が${sideTitle('gote', handicap)}の有利`}
          onClick={selectNearest}
        >
          <line className="situation__even" x1="0" x2={width} y1={HEIGHT / 2} y2={HEIGHT / 2} />
          <line className="situation__now" x1={xOf(step)} x2={xOf(step)} y1="0" y2={HEIGHT} />
          <polyline
            className="situation__line"
            points={evaluations.map(({ score }, ply) => `${xOf(ply)},${yOf(score)}`).join(' ')}
          />
          {turns.map(({ ply }) => (
            <path
              key={ply}
              className="situation__turn"
              d="M0 -5L5 0L0 5L-5 0Z"
              transform={`translate(${xOf(ply)} ${yOf(evaluations[ply].score)})`}
            />
          ))}
          <circle className="situation__dot" cx={xOf(step)} cy={yOf(current.score)} r="4" />
        </svg>
        <span className="situation__side situation__side--gote">△ 有利</span>
        <span className="situation__axis">
          <span>0</span>
          <span>{last}手</span>
        </span>
      </div>
      <div className="situation__foot">
        <p className="situation__now-text" aria-live="polite">
          {`${step}手目: ${situationText(current)}`}
        </p>
        <div className="situation__turns">
          <span>◆ 大きく動いた手:</span>
          {turns.length === 0 && <span>なし</span>}
          {turns.map(({ ply, kind }) => (
            <button key={ply} type="button" onClick={() => onSelect(ply)}>
              {kind === 'missedMate' ? `${ply}手目（詰みを逃した）` : `${ply}手目`}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
