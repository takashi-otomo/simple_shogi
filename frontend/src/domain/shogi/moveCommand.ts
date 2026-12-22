import type { HandPieceType, Square } from '../types'

/** これから指す手の指定。合法かどうかは、指すとき（advance・playMove）に確かめる */
export type MoveCommand =
  | {
      kind: 'move'
      from: Square
      to: Square
      /** 成りを選べる手では必ず指定する。選べない手では無視する（行き所のない駒は自動で成る） */
      promote?: boolean
    }
  | { kind: 'drop'; pieceType: HandPieceType; to: Square }
