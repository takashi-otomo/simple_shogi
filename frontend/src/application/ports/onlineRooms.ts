/** オンラインの対局の部屋を使う窓口 */
import type { SideChoice } from '../../domain/settings/types'
import type { Player } from '../../domain/shogi/types'
import type { RoomTerms } from '../online/protocol'

/** 着いた席。seat は本人だけが知る合言葉 */
export interface RoomSeat {
  readonly room: string
  readonly seat: string
  readonly player: Player
  /** 待合室で見つかった相手との対局 */
  readonly matched?: true
  /** 自分が招待した対局。待っている間に、リンクを出す */
  readonly invites?: {
    readonly terms: RoomTerms
    readonly side: SideChoice
    /** リンクを使えなくなる時刻（ミリ秒）。前の版で作った招待にはない */
    readonly expiresAt?: number
  }
}

/**
 * - unreachable: サーバーにつながらない
 * - tooFast: 続けて部屋を作りすぎた
 * - stopped: オンライン対戦を止めている
 */
export type RoomProblem = 'unreachable' | 'tooFast' | 'stopped'

export class RoomError extends Error {
  readonly problem: RoomProblem

  constructor(problem: RoomProblem) {
    super(problem)
    this.problem = problem
  }
}

export interface RoomLine {
  send(text: string): void
  close(): void
}

export interface RoomLineHandlers {
  onOpen(): void
  onText(text: string): void
  onClose(code: number): void
}

export interface OnlineRooms {
  /** 部屋を作って席に着く。できなければ RoomError */
  create(terms: RoomTerms, side: SideChoice): Promise<RoomSeat>
  /** 部屋の条件と、空いている側。部屋がなければ null。つながらなければ RoomError */
  find(room: string): Promise<{ terms: RoomTerms; free: Player | null } | null>
  /** 空いた席に着く。先に埋まっていれば null。つながらなければ RoomError */
  join(room: string): Promise<RoomSeat | null>
  open(room: string, handlers: RoomLineHandlers): RoomLine
  /** 待合室に入る。2 人そろうと LobbyMessage が届く */
  openLobby(handlers: RoomLineHandlers): RoomLine
  /** 圏外になった（false）、戻ったか画面を開き直した（true）を知らせる。返り値で止める */
  watchNetwork(listener: (reachable: boolean) => void): () => void
  /** 着いている席。画面を開き直したときに続きから指すために残す */
  loadSeat(): RoomSeat | null
  saveSeat(seat: RoomSeat | null): void
  linkTo(room: string): string
  /** 開いたリンクの部屋を知らせる。返り値で止める */
  watchInvitation(listener: (room: string) => void): () => void
}
