/** ストーリーの勝ちを、サーバーで確かめるためにやり取りするもの。サーバーと同じ型を使う */
import type { Challenge } from '../../domain/cpu/challenge'
import type { BeyondRecord, Readings } from '../../domain/record/beyond'
import type { StoryId } from '../../domain/cpu/character'
import type { CpuLevel } from '../../domain/cpu/levels'
import type { CpuStyle } from '../../domain/cpu/style'
import type { Game } from '../../domain/game/game'
import { encodeMove } from '../../domain/shogi/moveCode'
import type { Badges } from '../../domain/record/storyProgress'
import type { Player } from '../../domain/shogi/types'

/** 1 つのストーリーの、確かめ終わった勝ち進み。署名を付けて、使う人のブラウザーに置く */
export interface StoryProof {
  readonly story: StoryId
  /** 勝った人物の id */
  readonly beaten: readonly string[]
  /** 縛りで勝った人物。まだなければ省く */
  readonly badges?: Badges
  /** レベル 20 の先の相手との記録。まだなければ省く */
  readonly beyond?: BeyondRecord
}

/** 対局の始めに送る */
export interface TicketRequest {
  /** CPU_VERSION */
  readonly cpu: number
  readonly story: StoryId
  readonly character: string
  readonly cpuSide: Player
  /** 縛り。なければ省く */
  readonly challenge?: Challenge
  /** 署名の付いた StoryProof。まだなければ null */
  readonly proof: string | null
}

export interface StoryTicket {
  /** 署名の付いた券。そのまま送り返す */
  readonly ticket: string
  readonly seed: string
  readonly style: CpuStyle | null
  /** サーバーが振り駒をした対局での、CPU の側 */
  readonly cpuSide?: Player
}

/** いま見せてよい、レベル 20 の先の相手 */
export interface RevealedPerson {
  readonly id: string
  readonly level: CpuLevel
  /** まだ名乗っていなければ null */
  readonly name: string | null
  readonly lines: Partial<Readonly<Record<'select' | 'start' | 'win' | 'lose' | 'draw', string>>>
}
export interface Revealed {
  readonly people: readonly RevealedPerson[]
  /** 聞けた話。人物の id ごと */
  readonly readings?: Readings
}
/** 絵の種類（full・face・表情）ごとの data URL */
export type RevealedImages = Readonly<Record<string, string>>

/** 勝った対局 */
export interface StoryWinReport {
  /** 指し手の列（moveCode の形式） */
  readonly moves: readonly string[]
  /** 途中で読むのをやめた CPU の手。[何手指した後か, 時間を確かめた何回目でやめたか] */
  readonly stops: readonly (readonly [ply: number, check: number])[]
  /** 長く考えた CPU の手。何手指した後か */
  readonly longer: readonly number[]
}

/** CPU が考えた様子。何手指した後かで引く。待ったのあとは、指し直した手で上書きする */
export type CpuNotes = Map<number, { stoppedAt: number | null; thinksLonger: boolean }>

export function reportWin({ kifu }: Pick<Game, 'kifu'>, notes: CpuNotes): StoryWinReport {
  // 投了は指し手に残らないので、最後の手の後に考えた分まで入れる
  const used = [...notes].filter(([ply]) => ply <= kifu.length).sort(([a], [b]) => a - b)
  return {
    moves: kifu.map(({ move }) => encodeMove(move)),
    stops: used.flatMap(([ply, { stoppedAt }]) => (stoppedAt === null ? [] : [[ply, stoppedAt]])),
    longer: used.flatMap(([ply, { thinksLonger }]) => (thinksLonger ? [ply] : []))
  }
}
