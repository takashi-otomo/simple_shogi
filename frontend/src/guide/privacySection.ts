export const PRIVACY_SECTION = { id: 'privacy', title: '個人情報について' } as const
/** 章の、本文での id（目次から飛ぶ先） */
export const sectionId = (id: string) => `guide-${id}`
