/** 人物の演出の選び方と時間（#490）。見た目は components/CharacterScene.css */
import type { CueKind } from '../application/battleMood'
import type { CpuCharacter } from '../domain/cpu/character'

/** 対局の始め。versus は左右の対決、triple は後ろ・横・正面の三連カット */
export type StartScene = 'versus' | 'triple'
/** 相手が新しく開いたとき。shadow・doors・koma は正面の絵だけ、turn は振り向く */
export type EntranceScene = 'shadow' | 'doors' | 'koma' | 'turn'
/** 負けた相手が、振り返って歩き去る */
export type SceneKind = StartScene | EntranceScene | 'leave'

/** 演出の長さ。CSS には --d で渡す */
export const SCENE_MS: Readonly<Record<SceneKind, number>> = {
  versus: 2000,
  triple: 2200,
  shadow: 2600,
  doors: 2600,
  koma: 2800,
  turn: 2600,
  leave: 3000
}

/** このレベルからは 1 レベルに 1 人だけなので、特別な演出にする */
const SPECIAL_LEVEL = 15
const FRONT_ENTRANCES: readonly EntranceScene[] = ['shadow', 'doors', 'koma']

/** @param hasViews 横顔と後ろ姿の絵があるか。なければ、正面の絵だけの演出にする */
export const startScene = (
  { level }: Pick<CpuCharacter, 'level'>,
  hasViews: boolean
): StartScene => (level >= SPECIAL_LEVEL && hasViews ? 'triple' : 'versus')

/**
 * @param random 0 以上 1 未満の乱数
 * @param last 直前に出したもの。続けて同じものは選ばない
 */
export function entranceScene(
  { level }: Pick<CpuCharacter, 'level'>,
  hasViews: boolean,
  random: number,
  last: EntranceScene | null
): EntranceScene {
  if (level >= SPECIAL_LEVEL && hasViews) return 'turn'
  const choices = FRONT_ENTRANCES.filter((scene) => scene !== last)
  return choices[Math.floor(random * choices.length)]
}

/** 対局中のカットインの長さと言葉 */
export const CUE_MS: Readonly<Record<CueKind, number>> = { check: 1400, decisive: 1500, mate: 1700 }
export const CUE_WORDS: Readonly<Record<CueKind, string>> = {
  check: '王手',
  decisive: '勝負！',
  mate: '……見えた'
}

const CHAR_MS = 58
/** 出し終わってから、読むための間 */
const READ_MS = 1500

/** 口上を 1 文字ずつ出す時刻と、消すまでの長さ。句読点のあとは少し間を置く */
export function typing(text: string): {
  chars: readonly { char: string; at: number }[]
  total: number
} {
  let at = 0
  const all = [...text]
  const chars = all.map((char, index) => {
    const shown = { char, at }
    const ends = /[。！？]/.test(char) && !/[。！？]/.test(all[index + 1] ?? '')
    at += ends ? 380 : /[、…]/.test(char) ? 200 : CHAR_MS
    return shown
  })
  return { chars, total: at + READ_MS }
}
