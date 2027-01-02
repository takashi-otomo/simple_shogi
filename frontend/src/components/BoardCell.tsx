import type { AttackCount } from '../domain/shogi/movement'
import { squareName } from '../domain/shogi/square'
import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import { kifuPieceName, playerMark } from '../domain/shogi/pieces'
import type { Piece as PieceData, Player, Square } from '../domain/shogi/types'
import { Piece, type PieceProps } from './Piece'
import './BoardCell.css'

export interface BoardCellProps {
  square: Square
  piece: PieceData | null
  highlight: 'none' | 'hint' | 'selected' | 'check'
  /** 直前の手の行き先か、元のマスか */
  lastMove?: 'from' | 'to'
  /** 王手を知らせる光を、一度だけ出す */
  flash?: boolean
  /** ヒントで示すマスか */
  hinted?: boolean
  /** 詰まない王手に、相手が受けた駒のマスか */
  refuted?: boolean
  slide?: PieceProps['slide']
  arrival?: PieceProps['arrival']
  /** 取られた駒。取った駒が着くまで残して見せる */
  captured?: PieceData | null
  /** 手前（下側）に置く側。この側の駒が上を向く */
  viewer?: Player
  /** 駒落ち。読み上げの呼び方に使う */
  handicap?: Handicap | null
  /** 成ったばかりの駒を、裏返して見せる */
  flip?: PieceProps['flip']
  /** ドラッグでつかめる駒か */
  grabbable?: boolean
  /** この駒をつかんで、ほかの場所へ運んでいる */
  dragged?: boolean
  /** 運んでいる駒の真下の、行けるマス。指なら、指に隠れない大きな輪を出す */
  over?: 'mouse' | 'touch'
  /** 表示する利きの数。省略すると表示しない */
  attacks?: AttackCount
  onClick: (square: Square) => void
}

const PLAYERS: readonly Player[] = ['sente', 'gote']

const LAST_MOVE_DESCRIPTIONS = { from: '直前の手の元のマス', to: '直前の手の行き先' }

function cellState(highlight: BoardCellProps['highlight'], hasPiece: boolean) {
  if (highlight === 'none') return hasPiece ? 'piece' : 'empty'
  if (highlight === 'hint') return hasPiece ? 'capture' : 'hint'
  return highlight
}

export function BoardCell({
  square,
  piece,
  highlight,
  lastMove,
  flash,
  hinted,
  refuted,
  slide,
  arrival,
  captured,
  viewer = 'sente',
  handicap,
  flip,
  grabbable,
  dragged,
  over,
  attacks,
  onClick
}: BoardCellProps) {
  const state = cellState(highlight, piece !== null)
  const attackers = attacks ? PLAYERS.filter((player) => attacks[player] > 0) : []
  const label = [
    squareName(square),
    piece && `${sideTitle(piece.owner, handicap)}の${kifuPieceName(piece)}`,
    attackers.map((player) => `${sideTitle(player, handicap)}の利き${attacks?.[player]}`).join('、')
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className="board-cell"
      aria-label={label}
      // 色だけに頼らない。アクセシブル名はマスの指定に使うので変えず、説明に足す
      aria-description={lastMove && LAST_MOVE_DESCRIPTIONS[lastMove]}
      data-state={state}
      data-last={lastMove}
      data-hinted={hinted ? 'true' : undefined}
      data-refuted={refuted ? 'true' : undefined}
      data-grabbable={grabbable ? 'true' : undefined}
      data-dragged={dragged ? 'true' : undefined}
      data-over={over}
      onClick={() => onClick(square)}
    >
      {captured && (
        <span className="board-cell__captured" aria-hidden="true">
          <Piece piece={captured} viewer={viewer} />
        </span>
      )}
      {/* 続けて同じマスで取り合っても動きが始まるように、駒の持ち主が替わったら作り直す */}
      {piece && (
        <Piece
          key={piece.owner}
          piece={piece}
          slide={slide}
          arrival={arrival}
          flip={flip}
          viewer={viewer}
        />
      )}
      {flash && <span className="board-cell__flash" aria-hidden="true" />}
      {state === 'hint' && <span className="board-cell__dot" aria-hidden="true" />}
      {attackers.map((player) => (
        <span
          key={player}
          className="board-cell__attack"
          data-attack={player}
          data-near={player === viewer}
          aria-hidden="true"
        >
          <span className="board-cell__attack-mark">{playerMark(player)}</span>
          {attacks?.[player]}
        </span>
      ))}
    </button>
  )
}
