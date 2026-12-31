import type { HelperLine, HelperPose, HelperTalk } from './types'

/** せりふを 1 つ作る */
export const line = (pose: HelperPose, text: string, yomi: string): HelperLine => ({
  pose,
  text,
  yomi
})

/** 1 つの図の説明。はじめがあいさつ、続けて番号の順 */
export const talk = (greeting: HelperLine, ...points: HelperLine[]): HelperTalk => ({
  greeting,
  points
})
