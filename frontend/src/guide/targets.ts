/**
 * 戦法の注釈の対象を短く書くための関数。
 * 盤のマスのボタンの名前は「７六」（空き）か「７六 先手の歩」（駒あり）、
 * 持ち駒のボタンの名前は「角 1枚」で、駒台は「先手の持ち駒」。
 */
import type { GuideAnnotationAdjust, GuideHighlight, GuideTarget } from './types'

/** 注釈の対象と、その名前に含まれるはずの文字（GuideHighlight.expect） */
export interface GuideRef {
  target: GuideTarget
  expect?: string
}

const SQUARE = /^[１-９][一二三四五六七八九]$/

/** 盤のマス。例: cell('７六', '歩')。駒を省くと空きマス（expect なし） */
export function cell(square: string, piece?: string): GuideRef {
  if (!SQUARE.test(square)) throw new Error(`マスの書き方が違います: ${square}（例: ７六）`)
  const target: GuideTarget = { css: `.board [aria-label^="${square}"]` }
  return piece === undefined ? { target } : { target, expect: piece }
}

/** 持ち駒。例: hand('先手', '角')。駒を省くと駒台全体 */
export function hand(owner: '先手' | '後手', piece?: string): GuideRef {
  const name = `${owner}の持ち駒`
  if (piece === undefined) return { target: { role: 'region', name, exact: true } }
  return { target: { css: `[aria-label="${name}"] [aria-label^="${piece} "]` }, expect: piece }
}

/** 注釈を作る。指定順に 1 から番号を振る。content.ts の marks と同じ形で、cell・hand が使える。3 番目はポイントの説明 */
export const tacticMarks = (
  ...items: [GuideRef | GuideTarget, string, string?, GuideAnnotationAdjust?][]
): GuideHighlight[] =>
  items.map(([ref, caption, point, adjust], index) => {
    const { target, expect } = 'target' in ref ? ref : { target: ref, expect: undefined }
    return {
      target,
      label: index + 1,
      caption,
      ...(point ? { point } : {}),
      ...(expect !== undefined ? { expect } : {}),
      ...(adjust ? { adjust } : {})
    }
  })
