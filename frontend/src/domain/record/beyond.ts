/**
 * レベル 20 の先の相手の決まり（docs/story-challenges.md の 5 章）。
 * だれなのかは、開くまで分からないように、サーバーから届くまで画面のファイルに書かない
 */
import { CHALLENGES, type Challenge } from '../cpu/challenge'
import { beyondId, type CpuCharacter, type StoryId } from '../cpu/character'
import { LAST_LEVEL } from '../cpu/levels'
import { missingFor, type Badges } from './storyProgress'

/** 最後の 1 人に、続けて勝つ数 */
export const WINS_NEEDED = 3

export const isLastOpponent = (character: Pick<CpuCharacter, 'id'> | null | undefined): boolean =>
  character?.id === beyondId(LAST_LEVEL)

/** この先の相手との、確かめ終わった記録 */
export interface BeyondRecord {
  /** 平手で勝った相手。最後の 1 人は、続けて勝ち切ると入る */
  readonly beaten: readonly string[]
  readonly badges: Badges
  /** 最後の 1 人に、続けて勝っている数 */
  readonly streak: number
}

export const NO_BEYOND_RECORD: BeyondRecord = { beaten: [], badges: {}, streak: 0 }

export interface Beyond {
  readonly record: BeyondRecord
  /** 現れた相手。レベルの低い順 */
  readonly people: readonly CpuCharacter[]
}

/** ストーリーごとの、この先の相手。まだ作っていないストーリーと、サーバーのない版では省く */
export type Beyonds = Readonly<Partial<Record<StoryId, Beyond>>>

export const findBeyond = (beyond: Beyond | undefined, id: string): CpuCharacter | undefined =>
  beyond?.people.find((person) => person.id === id)

/** その相手に挑める縛り。平手で勝つと開く。最後の 1 人には、縛りがない */
export function beyondChallenges({ record }: Beyond, id: string): readonly Challenge[] {
  if (isLastOpponent({ id }) || !record.beaten.includes(id)) return []
  return CHALLENGES.filter((each) => missingFor(each, record.badges, id).length === 0)
}
