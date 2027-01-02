/** CPU の人物の名前と口上を、画面に出す形にする（#244・#265）。画面に出すだけで、記録・棋譜・履歴には入れない */
import type { CpuCharacter, StoryId } from '../domain/cpu/character'
import { cpuShortName, styleName, type CpuOpponent } from '../domain/cpu/opponent'
import type { Story } from '../domain/cpu/story'
import type { CpuStyle } from '../domain/cpu/style'
import type { CpuTaste } from '../domain/cpu/taste'
import type { Player } from '../domain/shogi/types'
import { APARTMENT_TEXT } from './stories/apartment'
import { GIRLS_SCHOOL_TEXT } from './stories/girlsSchool'
import { KOMOREBI_TEXT } from './stories/komorebi'
import { UNKNOWN_NAME } from './beyondText'
import type { CharacterText, StoryText } from './stories/types'

const STORY_TEXTS: Readonly<Record<StoryId, StoryText>> = {
  komorebi: KOMOREBI_TEXT,
  'girls-school': GIRLS_SCHOOL_TEXT,
  apartment: APARTMENT_TEXT
}

export const storyText = (story: StoryId): StoryText => STORY_TEXTS[story]

export const characterText = ({
  story,
  id,
  guest
}: Pick<CpuCharacter, 'story' | 'id' | 'guest'>): CharacterText =>
  guest ? { ...guest, name: guest.name ?? UNKNOWN_NAME } : STORY_TEXTS[story].characters[id]

/** 「レベル 1〜20・20 人のうち 3 人に勝ちました」 */
export function storyProgressText({ members }: Pick<Story, 'members'>, beaten: readonly string[]) {
  const count = members.filter(({ id }) => beaten.includes(id)).length
  const range = `レベル ${members[0].level}〜${members[members.length - 1].level}・${members.length} 人`
  if (count === 0) return `${range}・これから`
  return count === members.length
    ? `${range}の全員に勝ちました`
    : `${range}のうち ${count} 人に勝ちました`
}

/** 好きな手のクセを、一覧に出す短い言葉にしたもの */
const TASTE_TEXT: Readonly<Record<CpuTaste, string>> = {
  pawn: '歩が好き',
  capture: '駒取り好き',
  bishop: '角が好き',
  drop: '持ち駒好き',
  rook: '飛車が好き',
  knight: '桂馬が好き'
}

/** 本来のレベルと、得意の戦法か好きな手。「レベル 7・矢倉」「レベル 1・歩が好き」 */
export function profileText({ level, style, taste, anyStyle }: CpuCharacter): string {
  const habit = style ? styleName(style) : taste ? TASTE_TEXT[taste] : anyStyle && '何でも指す'
  return `レベル ${level}${habit ? `・${habit}` : ''}`
}

/** 対局の始めの名乗り。何でも指す人物は、この対局の戦法を告げる */
export function greetingOf(character: CpuCharacter, style: CpuStyle | null): string {
  const { greeting, greetingWith } = characterText(character)
  return greetingWith && style ? greetingWith(styleName(style)) : greeting
}

/** 対局者の欄の「モヘイ（レベル 3）」。人物がいなければ「CPU レベル 3」 */
export const cpuPlateName = (cpu: Pick<CpuOpponent, 'level' | 'character'>): string =>
  cpu.character ? `${characterText(cpu.character).name}（レベル ${cpu.level}）` : cpuShortName(cpu)

/** 結果のひとこと。人物がいなければ null */
export function cpuComment(
  { side, character }: Pick<CpuOpponent, 'side' | 'character'>,
  winner: Player | null
): string | null {
  if (!character) return null
  const { win, lose, draw } = characterText(character)
  if (winner === null) return draw
  return winner === side ? win : lose
}
