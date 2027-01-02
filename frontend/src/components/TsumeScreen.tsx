import { useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { Clock } from '../application/ports/clock'
import type { TsumeTally } from '../application/ports/tsumeTally'
import type { UsageReporter } from '../application/ports/usage'
import { countHints, currentHint, shownRefutation } from '../application/tsumeSession'
import { createEmptyBoard, emptyHand, pieceAt } from '../domain/shogi/board'
import { playerMark } from '../domain/shogi/pieces'
import { findKing } from '../domain/shogi/rules'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import { filterProblems, groupByMoves } from '../domain/tsume/problemFilter'
import { TSUME_PROBLEMS } from '../domain/tsume/problems'
import type { TsumeBestTimeRepository } from '../domain/tsume/tsumeBestTimeRepository'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { boardDrag, pieceFrom } from '../presentation/drag'
import { usePieceDrag } from '../hooks/usePieceDrag'
import { useFlip, useLatestMove } from '../hooks/useFlip'
import { useTsumeSession } from '../hooks/useTsumeSession'
import { formatClock, formatSolvedTime } from '../presentation/format'
import {
  tsumeBestText,
  tsumeGoal,
  tsumeHintCount,
  tsumeLevelText,
  tsumeStatusText,
  tsumeTitle
} from '../presentation/tsumeText'
import { Board } from './Board'
import { Button } from './Button'
import { DragPiece } from './DragPiece'
import { EarnedAchievements } from './EarnedAchievements'
import { Komadai } from './Komadai'
import { PromotionDialog } from './PromotionDialog'
import { RecordPanel } from './RecordPanel'
import { TsumeListDialog } from './TsumeListDialog'
import { TsumeStartDialog } from './TsumeStartDialog'
import { TurnIndicator } from './TurnIndicator'
import './TsumeScreen.css'

const GROUPS = groupByMoves(TSUME_PROBLEMS)

export interface TsumeScreenProps {
  clock: Clock
  bestTimeRepository: TsumeBestTimeRepository
  /** 渡すと、解いた数の達成を記録して知らせる */
  achievementRepository?: AchievementRepository
  /** 渡すと、始めたことと解いたことを記録する */
  usage?: UsageReporter
  /** 渡すと、解いた人数の合計を数える */
  tally?: TsumeTally | null
  /** 盤に利きの数を表示する */
  showAttacks?: boolean
  /** 相手の駒を、滑らせて動かすか */
  animatesMoves?: boolean
  /** スマホの画面の形にする（#213） */
  compact?: boolean
  /** スマホで「一覧から選ぶ」を置く、ヘッダーの場所 */
  headerSlot?: HTMLElement | null
}

const EMPTY_BOARD = createEmptyBoard()
const EMPTY_HAND = emptyHand()

/**
 * 詰将棋モードの画面（デザイン 24）。対局と同じ骨組み（App.css）を使い、盤と帯を対局と同じ場所に置く。
 * 局面はこの中だけで持ち、モードを切り替えると消える。最短の時間は保存し、解いた印にも使う
 */
export function TsumeScreen({
  clock,
  bestTimeRepository,
  achievementRepository,
  usage,
  tally,
  showAttacks = false,
  animatesMoves = true,
  compact = false,
  headerSlot = null
}: TsumeScreenProps) {
  const { session, reply, dispatch, bestTimes, improved, earned, elapsedMs } = useTsumeSession(
    TSUME_PROBLEMS[0],
    clock,
    bestTimeRepository,
    achievementRepository,
    usage,
    tally
  )
  const [startOpen, setStartOpen] = useState(true)
  const [listOpen, setListOpen] = useState(false)
  /** 出題する難易度。null は「すべて」 */
  const [levelFilter, setLevelFilter] = useState<TsumeLevel | null>(null)
  const listButtonRef = useRef<HTMLButtonElement>(null)

  const { problem, status, play, startedAt, solvedMs } = session
  const started = startedAt !== null
  const hint = currentHint(session)
  const refutation = shownRefutation(session)
  const { command } = hint ?? {}
  const hintSquares = [
    command?.kind === 'move' ? command.from : null,
    hint?.stage === 2 ? hint.command.to : null
  ].filter((square) => square !== null)
  const { selection, pendingPromotion, legalTargets } = play
  const { position, inCheck, kifu } = play.game
  const flip = useFlip(useLatestMove(kifu), animatesMoves, 0)
  const canPlay = started && status === 'solving' && !pendingPromotion && !reply
  const { drag, areaProps, pieceRef } = usePieceDrag({
    selected: selection,
    targets: legalTargets,
    enabled: canPlay,
    choosing: pendingPromotion !== null,
    animates: animatesMoves,
    onGrab: (source) =>
      dispatch(
        source.kind === 'square'
          ? { type: 'SELECT_SQUARE', square: source.square }
          : { type: 'SELECT_HAND', pieceType: source.pieceType }
      ),
    onDrop: (square) => dispatch({ type: 'SELECT_SQUARE', square }),
    onCancel: () => dispatch({ type: 'CLEAR_SELECTION' })
  })
  const draggedPiece = drag && pieceFrom(position, drag.source)
  const level = tsumeLevelText(problem.level)
  const group = GROUPS.find(({ problems }) => problems.includes(problem))!.problems
  const title = tsumeTitle(problem, group.indexOf(problem))
  const solvedCount = group.filter(({ id }) => bestTimes[id] !== undefined).length
  // 絞り込んでいるときは、その中で前後の問題へ移る
  const order = (item: TsumeProblem) => TSUME_PROBLEMS.indexOf(item)
  const playable = filterProblems(TSUME_PROBLEMS, { moves: null, level: levelFilter })
  const previous = playable.filter((item) => order(item) < order(problem)).at(-1)
  const next = playable.find((item) => order(item) > order(problem))
  const promotingPiece = pendingPromotion && pieceAt(position.board, pendingPromotion.from)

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
    // 描き終えてからフォーカスを確かめられるように、先に反映する
    flushSync(() => {
      dispatch({ type: 'OPEN', problem: item })
      setListOpen(false)
    })
    // 押したボタンが消えたか押せなくなったら、「一覧から選ぶ」へ移す。ダイアログを閉じると、そこへ戻る
    const focused = document.activeElement
    if (!(focused instanceof HTMLButtonElement) || focused.disabled) listButtonRef.current?.focus()
    setStartOpen(true)
  }

  const start = () => {
    dispatch({ type: 'START' })
    setStartOpen(false)
  }

  const showHint = () => {
    dispatch({ type: 'HINT' })
    // 2 段階目を出すとボタンが消えるので、フォーカスを「一覧から選ぶ」へ移す
    if (hint) listButtonRef.current?.focus()
  }

  const retry = () => {
    dispatch({ type: 'RETRY' })
    // 押したボタンが消えるので、フォーカスを「一覧から選ぶ」へ移す
    listButtonRef.current?.focus()
  }

  // 画面の部品。並べ方は PC とスマホで違うので、ここで作って下で置く
  const problemTitle = <h3 className="tsume__problem">{title}</h3>
  const levelText = (
    <p>
      難易度 {/* 星は飾り。読み上げでは段階の名前で伝える */}
      <span className="tsume__stars" aria-hidden="true">
        {level.stars}
      </span>{' '}
      {level.name}
    </p>
  )
  const levelGuide = <p className="tsume__guide">{level.guide}</p>
  const goal = <p>{tsumeGoal(problem)}</p>
  const bestTime = (
    <p className="tsume__guide tsume__best">最短 {tsumeBestText(problem, bestTimes[problem.id])}</p>
  )
  const solved = (
    <p>
      {problem.solution.length}手詰 {solvedCount} / {group.length}問 正解
    </p>
  )
  const filtered = levelFilter && (
    <p>
      ★{levelFilter} {tsumeLevelText(levelFilter).name} だけを出題中
    </p>
  )
  const startButton = !started && !startOpen && (
    <Button kind="primary" onClick={() => setStartOpen(true)}>
      始める
    </Button>
  )
  const hintButton = started && status === 'solving' && !reply && hint?.stage !== 2 && (
    <Button onClick={showHint}>{hint ? '行き先も見る' : 'ヒントを見る'}</Button>
  )
  const retryButton = status === 'incorrect' && !reply && (
    <Button kind="primary" onClick={retry}>
      もう一度
    </Button>
  )
  const lastProblem = status === 'correct' && !next && <p>これが最後の問題です。</p>
  const hintCount = started && (
    <p className="tsume__guide tsume__hints">{tsumeHintCount(problem, countHints(session))}</p>
  )
  const previousButton = (
    <Button disabled={!previous} onClick={() => previous && open(previous)}>
      前の問題
    </Button>
  )
  const nextButton = (
    <Button
      kind={status === 'correct' && next ? 'primary' : 'secondary'}
      disabled={!next}
      onClick={() => next && open(next)}
    >
      次の問題
    </Button>
  )
  const listButton = (
    <Button
      ref={listButtonRef}
      aria-label={compact ? '一覧から選ぶ' : undefined}
      onClick={() => setListOpen(true)}
    >
      {compact ? '一覧' : '一覧から選ぶ'}
    </Button>
  )

  const opponentBand = (
    <div className="player-band player-band--gote">
      <span className="tsume__side">{playerMark('gote')} 相手</span>
      <span className="tsume__rest">持ち駒：残り全部</span>
    </div>
  )
  const statusLine = (
    <div className="app__status">
      <TurnIndicator {...tsumeStatusText(session, improved)} />
      {!compact && <EarnedAchievements ids={earned} />}
    </div>
  )
  const board = (
    <div className="app__board">
      <Board
        // 先に考えられないように、始めるまで駒を出さない
        board={started ? position.board : EMPTY_BOARD}
        selected={selection?.kind === 'square' ? selection.square : null}
        targets={legalTargets}
        checkSquare={inCheck ? findKing(position.board, position.turn) : null}
        hinted={hintSquares}
        refuted={refutation?.to}
        slide={animatesMoves && reply?.kind === 'move' ? reply : null}
        flip={flip}
        showAttacks={showAttacks}
        grabbable={canPlay ? position.turn : null}
        drag={drag && boardDrag(drag)}
        onSquareClick={(square) => dispatch({ type: 'SELECT_SQUARE', square })}
      />
      {drag && draggedPiece && <DragPiece ref={pieceRef} drag={drag} piece={draggedPiece} />}
      {/* スマホでは行を増やせないので、盤の空いている下の段に重ねる */}
      {compact && <EarnedAchievements ids={earned} />}
    </div>
  )
  const solverBand = (
    <div className="player-band player-band--sente">
      <div className="tsume__you">
        <span className="tsume__side">{playerMark('sente')} あなた</span>
        <span className="player-plate__meaning">経過時間</span>
        <span className="tsume__time" role="timer" aria-label="経過時間">
          {solvedMs === null
            ? formatClock(Math.floor(elapsedMs / 1000))
            : formatSolvedTime(solvedMs)}
        </span>
        {compact && hintCount}
      </div>
      <Komadai
        owner="sente"
        hand={started ? position.hands.sente : EMPTY_HAND}
        selectedType={selection?.kind === 'hand' ? selection.pieceType : null}
        selectable={canPlay}
        draggedType={drag?.source.kind === 'hand' ? drag.source.pieceType : null}
        hintedType={command?.kind === 'drop' ? command.pieceType : null}
        onSelect={(pieceType) => dispatch({ type: 'SELECT_HAND', pieceType })}
      />
    </div>
  )

  return (
    <main className="app__main">
      {compact ? (
        <div className="app__game" {...areaProps}>
          {opponentBand}
          <section className="tsume-info" aria-label="詰将棋">
            {problemTitle}
            {levelText}
            {levelGuide}
            {goal}
            {solved}
            {filtered}
            {bestTime}
          </section>
          {statusLine}
          {board}
          {solverBand}
          <div className="tsume-actions">
            {previousButton}
            <div className="tsume-actions__main">
              {startButton}
              {hintButton}
              {retryButton}
              {lastProblem}
            </div>
            {nextButton}
          </div>
          {headerSlot && createPortal(listButton, headerSlot)}
        </div>
      ) : (
        <>
          <div className="app__game" {...areaProps}>
            {opponentBand}
            {statusLine}
            {board}
            {solverBand}
          </div>
          <div className="app__records">
            <RecordPanel title="詰将棋">
              <div className="tsume">
                {problemTitle}
                <div className="tsume__level">
                  {levelText}
                  {levelGuide}
                </div>
                <div className="tsume__goal">
                  {goal}
                  {bestTime}
                </div>
                <div className="tsume__next">
                  {startButton}
                  {hintButton}
                  {retryButton}
                  {lastProblem}
                  {hintCount}
                </div>
                <h3 className="tsume__choose">問題を選ぶ</h3>
                <div className="tsume__guide">
                  {solved}
                  {filtered}
                </div>
                <div className="tsume__move">
                  {previousButton}
                  {nextButton}
                  {listButton}
                </div>
              </div>
            </RecordPanel>
          </div>
        </>
      )}
      {listOpen && (
        <TsumeListDialog
          groups={GROUPS}
          current={problem}
          level={levelFilter}
          onLevel={setLevelFilter}
          bestTimes={bestTimes}
          onOpen={open}
          onClose={() => setListOpen(false)}
        />
      )}
      {startOpen && (
        <TsumeStartDialog
          title={title}
          problem={problem}
          best={bestTimes[problem.id]}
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
