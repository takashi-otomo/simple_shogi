import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Clock } from '../application/ports/clock'
import { createEmptyBoard, emptyHand, pieceAt } from '../domain/shogi/board'
import { playerMark } from '../domain/shogi/pieces'
import { findKing } from '../domain/shogi/rules'
import { filterProblems, type TsumeProblemFilter } from '../domain/tsume/problemFilter'
import { ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS, TSUME_PROBLEMS } from '../domain/tsume/problems'
import type { TsumeBestTimeRepository } from '../domain/tsume/tsumeBestTimeRepository'
import type { TsumeProblem } from '../domain/tsume/types'
import { useTsumeSession } from '../hooks/useTsumeSession'
import { formatClock, formatSolvedTime } from '../presentation/format'
import {
  tsumeBestText,
  tsumeGoal,
  tsumeLevelText,
  tsumeStatusText,
  tsumeTitle
} from '../presentation/tsumeText'
import { Board } from './Board'
import { Button } from './Button'
import { Komadai } from './Komadai'
import { PromotionDialog } from './PromotionDialog'
import { RecordPanel } from './RecordPanel'
import { TsumeProblemList } from './TsumeProblemList'
import { TsumeStartDialog } from './TsumeStartDialog'
import { TurnIndicator } from './TurnIndicator'
import './TsumeScreen.css'

const GROUPS = [ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS]

/** 手数ごとに数えた番号を付けた見出し */
const titleOf = (problem: TsumeProblem) => {
  const group = GROUPS.find((problems) => problems.includes(problem)) ?? TSUME_PROBLEMS
  return tsumeTitle(problem, group.indexOf(problem))
}

export interface TsumeScreenProps {
  clock: Clock
  bestTimeRepository: TsumeBestTimeRepository
}

const EMPTY_BOARD = createEmptyBoard()
const EMPTY_HAND = emptyHand()

/**
 * 詰将棋モードの画面（デザイン 24）。対局と同じ骨組み（App.css）を使い、盤と帯を対局と同じ場所に置く。
 * 局面はこの中だけで持ち、モードを切り替えると消える。最短の時間は保存し、解いた印にも使う
 */
export function TsumeScreen({ clock, bestTimeRepository }: TsumeScreenProps) {
  const { session, reply, dispatch, bestTimes, improved, elapsedMs } = useTsumeSession(
    TSUME_PROBLEMS[0],
    clock,
    bestTimeRepository
  )
  const [startOpen, setStartOpen] = useState(true)
  const [filter, setFilter] = useState<TsumeProblemFilter>({ moves: null, level: null })
  const currentRef = useRef<HTMLButtonElement>(null)

  const { problem, status, play, startedAt, solvedMs } = session
  const started = startedAt !== null
  const { selection, pendingPromotion, legalTargets } = play
  const { position, inCheck } = play.game
  const level = tsumeLevelText(problem.level)
  // 絞り込んでいるときは、その中で次の問題へ進む
  const next = filterProblems(TSUME_PROBLEMS, filter).find(
    (item) => TSUME_PROBLEMS.indexOf(item) > TSUME_PROBLEMS.indexOf(problem)
  )
  const promotingPiece = pendingPromotion && pieceAt(position.board, pendingPromotion.from)

  const isSolved = ({ id }: TsumeProblem) => bestTimes[id] !== undefined

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // ダイアログが出ているときは、ダイアログの操作にだけ使う
      if (event.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      dispatch({ type: 'CLEAR_SELECTION' })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  })

  /** 問題を開き、開始のダイアログを出す */
  const open = (item: TsumeProblem) => {
    // 描き終えてから番号へ移せるように、先に反映する。ダイアログを閉じると、フォーカスは番号へ戻る
    flushSync(() => dispatch({ type: 'OPEN', problem: item }))
    currentRef.current?.focus()
    setStartOpen(true)
  }

  const start = () => {
    dispatch({ type: 'START' })
    setStartOpen(false)
  }

  const retry = () => {
    dispatch({ type: 'RETRY' })
    // 押したボタンが消えるので、フォーカスを問題の番号へ移す
    currentRef.current?.focus()
  }

  return (
    <main className="app__main">
      <div className="app__game">
        <div className="player-band player-band--gote">
          <span className="tsume__side">{playerMark('gote')} 相手</span>
          <span className="tsume__rest">持ち駒：残り全部</span>
        </div>
        <div className="app__status">
          <TurnIndicator {...tsumeStatusText(session, improved)} />
        </div>
        <div className="app__board">
          <Board
            // 先に考えられないように、始めるまで駒を出さない
            board={started ? position.board : EMPTY_BOARD}
            selected={selection?.kind === 'square' ? selection.square : null}
            targets={legalTargets}
            checkSquare={inCheck ? findKing(position.board, position.turn) : null}
            slide={reply?.kind === 'move' ? reply : null}
            onSquareClick={(square) => dispatch({ type: 'SELECT_SQUARE', square })}
          />
        </div>
        <div className="player-band player-band--sente">
          <div className="tsume__you">
            <span className="tsume__side">{playerMark('sente')} あなた</span>
            <span className="player-plate__meaning">経過時間</span>
            <span className="tsume__time" role="timer" aria-label="経過時間">
              {solvedMs === null
                ? formatClock(Math.floor(elapsedMs / 1000))
                : formatSolvedTime(solvedMs)}
            </span>
          </div>
          <Komadai
            owner="sente"
            hand={started ? position.hands.sente : EMPTY_HAND}
            selectedType={selection?.kind === 'hand' ? selection.pieceType : null}
            selectable={started && status === 'solving' && !pendingPromotion && !reply}
            onSelect={(pieceType) => dispatch({ type: 'SELECT_HAND', pieceType })}
          />
        </div>
      </div>
      <div className="app__records">
        <RecordPanel title="詰将棋">
          <div className="tsume">
            <h3 className="tsume__problem">{titleOf(problem)}</h3>
            <div className="tsume__level">
              <p>
                難易度 {/* 星は飾り。読み上げでは段階の名前で伝える */}
                <span className="tsume__stars" aria-hidden="true">
                  {level.stars}
                </span>{' '}
                {level.name}
              </p>
              <p className="tsume__guide">{level.guide}</p>
            </div>
            <div className="tsume__goal">
              <p>{tsumeGoal(problem)}</p>
              <p className="tsume__guide">最短 {tsumeBestText(bestTimes[problem.id])}</p>
            </div>
            <div className="tsume__next">
              {!started && !startOpen && (
                <Button kind="primary" onClick={() => setStartOpen(true)}>
                  始める
                </Button>
              )}
              {status === 'incorrect' && (
                <Button kind="primary" onClick={retry}>
                  もう一度
                </Button>
              )}
              {status === 'correct' && next && (
                <Button kind="primary" onClick={() => open(next)}>
                  次の問題
                </Button>
              )}
              {status === 'correct' && !next && <p>これが最後の問題です。</p>}
            </div>
            <TsumeProblemList
              groups={GROUPS}
              current={problem}
              filter={filter}
              onFilter={setFilter}
              titleOf={titleOf}
              isSolved={isSolved}
              onOpen={open}
              currentRef={currentRef}
            />
          </div>
        </RecordPanel>
      </div>
      {startOpen && (
        <TsumeStartDialog
          title={titleOf(problem)}
          level={problem.level}
          bestMs={bestTimes[problem.id]}
          onStart={start}
          onCancel={() => setStartOpen(false)}
        />
      )}
      {pendingPromotion && promotingPiece && (
        <PromotionDialog
          open
          piece={promotingPiece}
          from={pendingPromotion.from}
          to={pendingPromotion.to}
          onChoose={(promote) => dispatch({ type: 'CHOOSE_PROMOTION', promote })}
        />
      )}
    </main>
  )
}
