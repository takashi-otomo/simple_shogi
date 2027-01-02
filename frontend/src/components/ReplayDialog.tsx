import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PositionAnalyst } from '../application/ports/positionAnalyst'
import { keyMove, type GameAnalysis } from '../domain/cpu/analysis'
import { formatRecordDate } from '../presentation/format'
import { resultLabel } from '../presentation/resultLabel'
import { replayMoveCodes } from '../domain/game/replay'
import { handicapName, sideTitle, type Handicap } from '../domain/shogi/handicap'
import { opponent, playerMark } from '../domain/shogi/pieces'
import type { GameRecord } from '../domain/record/types'
import type { Move, Player } from '../domain/shogi/types'
import { ARRIVAL_MS, useArrival } from '../hooks/useArrival'
import { useCompactLayout } from '../hooks/useCompactLayout'
import { useFlip } from '../hooks/useFlip'
import { Board } from './Board'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Komadai } from './Komadai'
import { SituationPanel } from './SituationPanel'
import './ReplayDialog.css'

export interface ReplayDialogProps {
  open: boolean
  /** moves があるもの */
  record: GameRecord
  onClose: () => void
  analyst: PositionAnalyst
  /** 形勢を調べ終わった */
  onAnalyzed: (analysis: GameAnalysis) => void
  /** 手前（下側）に置く側 */
  viewer?: Player
  /** 1 手進めたときに、駒を動かして見せるか */
  animatesMoves?: boolean
  /** 開いたらすぐに形勢を調べ、いちばん大きく動いた手へ移るか */
  findsKeyMove?: boolean
  /** 棋譜の書き出しボタンなどを差し込む場所 */
  extraActions?: ReactNode
}

const noop = () => {}

export function ReplayDialog({ open, record, ...rest }: ReplayDialogProps) {
  if (!open) return null
  // 別の対局を開いたときは最後の局面から始め直す
  return <ReplayBody key={record.id} record={record} {...rest} />
}

/** 保存データが壊れていて指し直せないときは null */
function safeReplay(
  moves: readonly string[],
  handicap: Handicap | undefined
): ReturnType<typeof replayMoveCodes> | null {
  try {
    return replayMoveCodes(moves, handicap)
  } catch {
    return null
  }
}

function ReplayBody({ record, onClose, ...rest }: Omit<ReplayDialogProps, 'open'>) {
  const replay = useMemo(() => safeReplay(record.moves ?? [], record.handicap), [record])
  if (!replay) {
    return (
      <Dialog
        open
        title="対局の再生"
        message="この対局の記録は読み込めないため、再生できません。"
        onClose={onClose}
        actions={
          <Button kind="primary" onClick={onClose}>
            閉じる
          </Button>
        }
      />
    )
  }
  return <RecordReplay replay={replay} record={record} onClose={onClose} {...rest} />
}

type Replay = ReturnType<typeof replayMoveCodes>

function RecordReplay({
  replay,
  record,
  analyst,
  onAnalyzed,
  findsKeyMove = false,
  ...rest
}: Omit<ReplayDialogProps, 'open'> & { replay: Replay }) {
  const { handicap } = record
  const { positions, entries } = replay
  /** いちばん大きく動いた手。なければ最後の手 */
  const keyStep = ({ evaluations }: GameAnalysis) =>
    keyMove(evaluations, positions[0].turn)?.ply ?? entries.length
  return (
    <ReplayView
      {...rest}
      replay={replay}
      title="対局の再生"
      handicap={handicap}
      initialStep={findsKeyMove && record.analysis ? keyStep(record.analysis) : entries.length}
      summary={
        <>
          <span>{formatRecordDate(record.startedAt)}</span>
          {handicap && <span>{handicapName(handicap)}</span>}
          <span>{resultLabel(record)}</span>
        </>
      }
      renderSituation={(step, go) => (
        <SituationPanel
          positions={positions}
          handicap={handicap}
          analysis={record.analysis}
          analyst={analyst}
          onAnalyzed={(analysis) => {
            onAnalyzed(analysis)
            if (findsKeyMove) go(keyStep(analysis))
          }}
          findsKeyMove={findsKeyMove}
          step={step}
          onSelect={go}
        />
      )}
    />
  )
}

export interface ReplayViewProps {
  replay: Replay
  title: string
  summary: ReactNode
  handicap?: Handicap
  /** 開いたときに見せる手数 */
  initialStep: number
  /** 初めの手が、何手目か */
  firstPly?: number
  /** 棋譜の最後に、手の空いた行を置くか */
  hasGap?: boolean
  onClose: () => void
  viewer?: Player
  animatesMoves?: boolean
  /** 形勢の欄。省くと、棋譜を上から下まで使う */
  renderSituation?: (step: number, go: (step: number) => void) => ReactNode
  extraActions?: ReactNode
}

/** 盤と棋譜を並べて、1 手ずつ見せる */
export function ReplayView({
  replay: { positions, entries },
  title,
  summary,
  handicap,
  initialStep,
  firstPly = 1,
  hasGap = false,
  onClose,
  viewer = 'sente',
  animatesMoves = true,
  renderSituation,
  extraActions
}: ReplayViewProps) {
  const last = entries.length
  /** move: 1 手進めて着いた手。戻したときと、離れた手へ移ったときは null */
  const [{ step, move }, setShown] = useState<{ step: number; move: Move | null }>({
    step: initialStep,
    move: null
  })
  const { arrival, areaRef } = useArrival(move, animatesMoves)
  const flip = useFlip(move, animatesMoves, ARRIVAL_MS)
  const currentRef = useRef<HTMLButtonElement>(null)
  const compact = useCompactLayout()

  const show = useCallback(
    (choose: (step: number) => number) =>
      setShown((current) => {
        const next = Math.min(last, Math.max(0, choose(current.step)))
        if (next === current.step) return current
        // 同じ手をもう一度見せるときも動くように、新しいオブジェクトにする
        return {
          step: next,
          move: next === current.step + 1 ? { ...entries[next - 1].move } : null
        }
      }),
    [entries, last]
  )
  const go = (next: number) => show(() => next)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      show((s) => s + (event.key === 'ArrowLeft' ? -1 : 1))
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [show])

  useEffect(() => {
    // スマホでは棋譜も盤も同じところを動かすので、合わせると盤が画面から出る（#213）
    if (compact) return
    currentRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [step, compact])

  const position = positions[step]
  const entry = step > 0 ? entries[step - 1] : null
  const label = entry ? `${firstPly + step - 1}手目 ${entry.notation}` : '開始局面'

  const band = (owner: Player) => (
    <div className={`player-band replay-dialog__band replay-dialog__band--${owner}`}>
      <span className="replay-dialog__side">{`${playerMark(owner)}${sideTitle(owner, handicap)}`}</span>
      <Komadai
        owner={owner}
        handicap={handicap}
        hand={position.hands[owner]}
        viewer={viewer}
        selectedType={null}
        selectable={false}
        onSelect={noop}
      />
    </div>
  )

  // 対局と同じ配置（リデザイン #101、デザイン 21）: 左の列に相手の帯・盤・手前の側の帯と操作、右の列に棋譜と書き出し。
  // 形勢は、画面が高ければ操作の下、低ければ右の列の上に、CSS で置く
  // 「閉じる」はダイアログの操作の欄に置き、CSS で見出しの右に寄せる
  return (
    <Dialog
      open
      title={title}
      className={`replay-dialog${renderSituation ? '' : ' replay-dialog--plain'}`}
      onClose={onClose}
      initialFocus="last"
      actions={
        <Button kind="primary" onClick={onClose}>
          閉じる
        </Button>
      }
    >
      <p className="replay-dialog__summary">{summary}</p>
      <div className="replay-dialog__body">
        <div className="replay-dialog__main" ref={areaRef}>
          {band(opponent(viewer))}
          <div className="replay-dialog__board">
            <Board
              board={position.board}
              selected={entry ? entry.move.to : null}
              targets={[]}
              checkSquare={null}
              lastMove={entry?.move}
              arrival={arrival}
              flip={flip}
              viewer={viewer}
              handicap={handicap}
              onSquareClick={noop}
            />
          </div>
          {band(viewer)}
          <p className="replay-dialog__label" aria-live="polite">
            {label}
          </p>
          <div className="replay-dialog__controls">
            <Button size="sm" disabled={step === 0} onClick={() => go(0)}>
              最初へ
            </Button>
            <Button size="sm" disabled={step === 0} onClick={() => go(step - 1)}>
              1手戻る
            </Button>
            <Button size="sm" disabled={step === last} onClick={() => go(step + 1)}>
              1手進む
            </Button>
            <Button size="sm" disabled={step === last} onClick={() => go(last)}>
              最後へ
            </Button>
            <input
              type="range"
              className="replay-dialog__slider"
              aria-label="手数"
              min={0}
              max={last}
              value={step}
              onChange={(event) => go(Number(event.target.value))}
            />
          </div>
        </div>
        {renderSituation?.(step, go)}
        <section className="replay-dialog__records" aria-labelledby="replay-kifu-title">
          <h3 id="replay-kifu-title" className="replay-dialog__records-title">
            棋譜
          </h3>
          <ol className="replay-dialog__kifu" aria-label="棋譜">
            {entries.map((item, i) => (
              <li key={i}>
                <button
                  type="button"
                  ref={i + 1 === step ? currentRef : undefined}
                  className="replay-dialog__kifu-row"
                  aria-current={i + 1 === step ? 'step' : undefined}
                  onClick={() => go(i + 1)}
                >
                  <span className="replay-dialog__kifu-num">{firstPly + i}</span>
                  {item.notation}
                </button>
              </li>
            ))}
            {hasGap && (
              <li className="replay-dialog__kifu-row replay-dialog__kifu-row--gap">
                <span className="replay-dialog__kifu-num">{firstPly + last}</span>
                <span className="replay-dialog__gap" role="img" aria-label="空欄" />
              </li>
            )}
          </ol>
          {extraActions && <div className="replay-dialog__export">{extraActions}</div>}
        </section>
      </div>
    </Dialog>
  )
}
