import { useEffect, useReducer, useRef, useState } from 'react'
import { createTsumeSession, tsumeSessionReducer } from '../application/tsumeSession'
import { pieceAt } from '../domain/shogi/board'
import { playerMark } from '../domain/shogi/pieces'
import { findKing } from '../domain/shogi/rules'
import { ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS, TSUME_PROBLEMS } from '../domain/tsume/problems'
import type { TsumeProblem } from '../domain/tsume/types'
import { tsumeGoal, tsumeLevelText, tsumeStatusText, tsumeTitle } from '../presentation/tsumeText'
import { Board } from './Board'
import { Button } from './Button'
import { Komadai } from './Komadai'
import { PromotionDialog } from './PromotionDialog'
import { RecordPanel } from './RecordPanel'
import { TurnIndicator } from './TurnIndicator'
import './TsumeScreen.css'

const GROUPS = [ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS]

/** 手数ごとに数えた番号を付けた見出し */
const titleOf = (problem: TsumeProblem) => {
  const group = GROUPS.find((problems) => problems.includes(problem)) ?? TSUME_PROBLEMS
  return tsumeTitle(problem, group.indexOf(problem))
}

/**
 * 詰将棋モードの画面（デザイン 24）。対局と同じ骨組み（App.css）を使い、盤と帯を対局と同じ場所に置く。
 * 局面も解いた印もこの中だけで持ち、モードを切り替えると消える
 */
export function TsumeScreen() {
  const [session, dispatch] = useReducer(tsumeSessionReducer, TSUME_PROBLEMS[0], createTsumeSession)
  const [solvedBefore, setSolvedBefore] = useState<ReadonlySet<string>>(new Set())
  const problemsRef = useRef<HTMLDivElement>(null)

  const { problem, status, play } = session
  const { selection, pendingPromotion, legalTargets } = play
  const { position, inCheck } = play.game
  const index = TSUME_PROBLEMS.indexOf(problem)
  const level = tsumeLevelText(problem.level)
  const isLast = index === TSUME_PROBLEMS.length - 1
  const promotingPiece = pendingPromotion && pieceAt(position.board, pendingPromotion.from)

  const isSolved = (id: string) =>
    solvedBefore.has(id) || (id === problem.id && status === 'correct')

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // ダイアログが出ているときは、ダイアログの操作にだけ使う
      if (event.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      dispatch({ type: 'CLEAR_SELECTION' })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  /** 問題を初めの局面で開く。押したボタンが消えるので、フォーカスはその問題の番号へ移す */
  const open = (next: number) => {
    if (status === 'correct') setSolvedBefore(new Set([...solvedBefore, problem.id]))
    dispatch({ type: 'OPEN', problem: TSUME_PROBLEMS[next] })
    problemsRef.current?.querySelectorAll('button')[next]?.focus()
  }

  return (
    <main className="app__main">
      <div className="app__game">
        <div className="player-band player-band--gote">
          <span className="tsume__side">{playerMark('gote')} 相手</span>
          <span className="tsume__rest">持ち駒：残り全部</span>
        </div>
        <div className="app__status">
          <TurnIndicator {...tsumeStatusText(problem, status, play.game.kifu)} />
        </div>
        <div className="app__board">
          <Board
            board={position.board}
            selected={selection?.kind === 'square' ? selection.square : null}
            targets={legalTargets}
            checkSquare={inCheck ? findKing(position.board, position.turn) : null}
            onSquareClick={(square) => dispatch({ type: 'SELECT_SQUARE', square })}
          />
        </div>
        <div className="player-band player-band--sente">
          <span className="tsume__side">{playerMark('sente')} あなた</span>
          <Komadai
            owner="sente"
            hand={position.hands.sente}
            selectedType={selection?.kind === 'hand' ? selection.pieceType : null}
            selectable={status === 'solving' && !pendingPromotion}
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
            <p>{tsumeGoal(problem)}</p>
            <div className="tsume__next">
              {status === 'incorrect' && (
                <Button kind="primary" onClick={() => open(index)}>
                  もう一度
                </Button>
              )}
              {status === 'correct' && !isLast && (
                <Button kind="primary" onClick={() => open(index + 1)}>
                  次の問題
                </Button>
              )}
              {status === 'correct' && isLast && <p>これが最後の問題です。</p>}
            </div>
            <h3 className="tsume__list-title">問題を選ぶ</h3>
            <div ref={problemsRef} className="tsume__groups">
              {GROUPS.map((group) => (
                <section key={group[0].id}>
                  <h4 className="tsume__group">{group[0].solution.length}手詰</h4>
                  <ul className="tsume__problems">
                    {group.map((item, i) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="tsume__number"
                          aria-label={`${titleOf(item)}${isSolved(item.id) ? ' 正解済み' : ''}`}
                          aria-current={item === problem ? 'true' : undefined}
                          onClick={() => open(TSUME_PROBLEMS.indexOf(item))}
                        >
                          {i + 1}
                          {isSolved(item.id) && <span className="tsume__check">✓</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </RecordPanel>
      </div>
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
