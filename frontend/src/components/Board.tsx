import { countAttacks } from '../domain/shogi/movement'
import { sameSquare } from '../domain/shogi/square'
import type { Board as BoardData, Square } from '../domain/shogi/types'
import { BoardCell, type BoardCellProps } from './BoardCell'
import './Board.css'

export interface BoardProps {
  board: BoardData
  selected: Square | null
  targets: readonly Square[]
  checkSquare: Square | null
  /** ヒントで示すマス */
  hinted?: readonly Square[]
  /** 詰まない王手に、相手が受けた駒のマス */
  refuted?: Square
  /** 滑らせて動かす駒の、元のマスと行き先。盤の局面は、動き終わってから呼び出し側が進める */
  slide?: { from: Square; to: Square } | null
  /** マスごとに、先手と後手の利きの数を表示する */
  showAttacks?: boolean
  onSquareClick: (square: Square) => void
}

const FILE_LABELS = ['9', '8', '7', '6', '5', '4', '3', '2', '1']
const RANK_LABELS = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

export function Board({
  board,
  selected,
  targets,
  checkSquare,
  hinted = [],
  refuted,
  slide = null,
  showAttacks = false,
  onSquareClick
}: BoardProps) {
  const highlightOf = (square: Square): BoardCellProps['highlight'] => {
    if (selected && sameSquare(selected, square)) return 'selected'
    if (checkSquare && sameSquare(checkSquare, square)) return 'check'
    return targets.some((target) => sameSquare(target, square)) ? 'hint' : 'none'
  }

  /** このマスの駒を滑らせるなら、動くマスの数 */
  const slideOf = (square: Square) =>
    slide && sameSquare(slide.from, square)
      ? { cols: slide.to.col - square.col, rows: slide.to.row - square.row }
      : undefined

  const attacks = showAttacks ? countAttacks(board) : null

  return (
    <div className="board">
      <div className="board__files" aria-hidden="true">
        {FILE_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="board__grid" role="grid" aria-label="将棋盤">
        {board.map((cells, row) => (
          <div className="board__row" role="row" key={row}>
            {cells.map((piece, col) => (
              <div className="board__cell" role="gridcell" key={col}>
                <BoardCell
                  square={{ row, col }}
                  piece={piece}
                  highlight={highlightOf({ row, col })}
                  hinted={hinted.some((square) => sameSquare(square, { row, col }))}
                  refuted={refuted && sameSquare(refuted, { row, col })}
                  slide={slideOf({ row, col })}
                  attacks={attacks?.[row][col]}
                  onClick={onSquareClick}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="board__ranks" aria-hidden="true">
        {RANK_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  )
}
