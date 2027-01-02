import { countAttacks } from '../domain/shogi/movement'
import type { Handicap } from '../domain/shogi/handicap'
import { sameSquare } from '../domain/shogi/square'
import type { Board as BoardData, Move, Player, Square } from '../domain/shogi/types'
import { BoardCell, type BoardCellProps } from './BoardCell'
import './Board.css'

export interface BoardProps {
  board: BoardData
  selected: Square | null
  targets: readonly Square[]
  checkSquare: Square | null
  /** 王手の玉のマスを、駒が着いた後に一度だけ光らせるか */
  flashesCheck?: boolean
  /** 直前の手。行き先と、盤の駒を動かした手は元のマスに印を付ける */
  lastMove?: Move | null
  /** ヒントで示すマス */
  hinted?: readonly Square[]
  /** 詰まない王手に、相手が受けた駒のマス */
  refuted?: Square
  /** 滑らせて動かす駒の、元のマスと行き先。盤の局面は、動き終わってから呼び出し側が進める */
  slide?: { from: Square; to: Square } | null
  /** 指し終わった手。駒を、来た所から動かして見せる。盤の局面は、もう進んでいる */
  arrival?: Move | null
  /** 成ったばかりの駒を、裏返して見せる */
  flip?: (NonNullable<BoardCellProps['flip']> & { square: Square }) | null
  /** ドラッグでつかめる駒の持ち主。いま指す側だけを渡す */
  grabbable?: Player | null
  /** つかんでいる駒の元のマス（持ち駒なら null）と、真下の行けるマス */
  drag?: { from: Square | null; over: Square | null; touch: boolean } | null
  /** マスごとに、先手と後手の利きの数を表示する */
  showAttacks?: boolean
  /** 手前（下側）に置く側。後手なら盤を 180 度回して見せる */
  viewer?: Player
  /** 駒落ち。読み上げの呼び方に使う */
  handicap?: Handicap | null
  onSquareClick: (square: Square) => void
}

const FILE_LABELS = ['9', '8', '7', '6', '5', '4', '3', '2', '1']
const RANK_LABELS = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const INDEXES = FILE_LABELS.map((_, i) => i)
const REVERSED_INDEXES = [...INDEXES].reverse()

export function Board({
  board,
  selected,
  targets,
  checkSquare,
  lastMove = null,
  flashesCheck = false,
  hinted = [],
  refuted,
  slide = null,
  arrival = null,
  flip = null,
  grabbable = null,
  drag = null,
  showAttacks = false,
  viewer = 'sente',
  handicap,
  onSquareClick
}: BoardProps) {
  const highlightOf = (square: Square): BoardCellProps['highlight'] => {
    if (selected && sameSquare(selected, square)) return 'selected'
    if (checkSquare && sameSquare(checkSquare, square)) return 'check'
    return targets.some((target) => sameSquare(target, square)) ? 'hint' : 'none'
  }

  const lastMoveOf = (square: Square): BoardCellProps['lastMove'] => {
    if (!lastMove) return undefined
    if (sameSquare(lastMove.to, square)) return 'to'
    return lastMove.kind === 'move' && sameSquare(lastMove.from, square) ? 'from' : undefined
  }

  /** 行と列を画面に並べる順（左上から）。後手から見るときは逆にする */
  const order = viewer === 'sente' ? INDEXES : REVERSED_INDEXES
  const forward = viewer === 'sente' ? 1 : -1

  /** このマスの駒を滑らせるなら、画面の上で動くマスの数 */
  const slideOf = (square: Square) =>
    slide && sameSquare(slide.from, square)
      ? {
          cols: (slide.to.col - square.col) * forward,
          rows: (slide.to.row - square.row) * forward
        }
      : undefined

  /** このマスに着いた駒が、どこから来たか */
  const arrivalOf = (square: Square): BoardCellProps['arrival'] => {
    if (!arrival || !sameSquare(arrival.to, square)) return undefined
    if (arrival.kind === 'drop') return { kind: 'drop' }
    return {
      kind: 'move',
      cols: (arrival.from.col - square.col) * forward,
      rows: (arrival.from.row - square.row) * forward
    }
  }
  const capturedAt = (square: Square) =>
    arrival?.kind === 'move' && sameSquare(arrival.to, square) ? arrival.captured : null

  const attacks = showAttacks ? countAttacks(board) : null

  return (
    <div className="board">
      <div className="board__files" aria-hidden="true">
        {order.map((col) => (
          <span key={col}>{FILE_LABELS[col]}</span>
        ))}
      </div>
      <div className="board__grid" role="grid" aria-label="将棋盤">
        {order.map((row) => (
          <div className="board__row" role="row" key={row}>
            {order.map((col) => (
              <div className="board__cell" role="gridcell" key={col} data-square={`${row}-${col}`}>
                <BoardCell
                  square={{ row, col }}
                  piece={board[row][col]}
                  viewer={viewer}
                  handicap={handicap}
                  highlight={highlightOf({ row, col })}
                  lastMove={lastMoveOf({ row, col })}
                  flash={
                    flashesCheck &&
                    !arrival &&
                    checkSquare !== null &&
                    sameSquare(checkSquare, { row, col })
                  }
                  hinted={hinted.some((square) => sameSquare(square, { row, col }))}
                  refuted={refuted && sameSquare(refuted, { row, col })}
                  slide={slideOf({ row, col })}
                  arrival={arrivalOf({ row, col })}
                  captured={capturedAt({ row, col })}
                  flip={flip && sameSquare(flip.square, { row, col }) ? flip : undefined}
                  grabbable={grabbable !== null && board[row][col]?.owner === grabbable}
                  dragged={Boolean(drag?.from && sameSquare(drag.from, { row, col }))}
                  over={
                    drag?.over && sameSquare(drag.over, { row, col })
                      ? drag.touch
                        ? 'touch'
                        : 'mouse'
                      : undefined
                  }
                  attacks={attacks?.[row][col]}
                  onClick={onSquareClick}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="board__ranks" aria-hidden="true">
        {order.map((row) => (
          <span key={row}>{RANK_LABELS[row]}</span>
        ))}
      </div>
    </div>
  )
}
