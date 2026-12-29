import { POLICY_TITLE, TERMS_TITLE } from '../presentation/terms'

/** 遊び方の末尾に置く、利用規約とサイトポリシーの章 */
export const LEGAL_SECTIONS = [
  { id: 'terms', title: TERMS_TITLE },
  { id: 'privacy', title: POLICY_TITLE }
] as const

/** 章の、本文での id（目次から飛ぶ先） */
export const sectionId = (id: string) => `guide-${id}`
