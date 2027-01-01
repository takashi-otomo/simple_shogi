/** 通知の、届いた時刻と既読 */
import type { StoryId } from '../domain/cpu/character'
import { unlockPrefix } from '../domain/record/unlocks'
import type { InboxMemory } from './ports/inbox'

export interface Arrivals {
  /** いまの版の更新の知らせ */
  readonly release: string
  /** いま開いている解放 */
  readonly unlocks: readonly string[]
  /** はじめてアプリを使う人か */
  readonly newcomer: boolean
}

/** まだ覚えていないものを足す。なければ、同じものを返す */
export function noteArrivals(
  memory: InboxMemory | null,
  { release, unlocks, newcomer }: Arrivals,
  now: Date
): InboxMemory {
  // 通知ができる前からの解放は、もう知っているので読んだことにする
  if (!memory) {
    return Object.fromEntries([
      [release, { at: null, read: newcomer }],
      ...unlocks.map((id) => [id, { at: null, read: true }])
    ])
  }
  const fresh = [release, ...unlocks].filter((id) => !memory[id])
  if (fresh.length === 0) return memory
  const at = now.toISOString()
  return { ...memory, ...Object.fromEntries(fresh.map((id) => [id, { at, read: false }])) }
}

export const isUnread = (memory: InboxMemory, id: string): boolean => memory[id]?.read === false

/** 読んだことにする。id を省くと全部。変わらなければ、同じものを返す */
export function markRead(memory: InboxMemory, id?: string): InboxMemory {
  const fresh = Object.keys(memory).filter(
    (each) => isUnread(memory, each) && (id === undefined || each === id)
  )
  if (fresh.length === 0) return memory
  return {
    ...memory,
    ...Object.fromEntries(fresh.map((each) => [each, { ...memory[each], read: true }]))
  }
}

/** 進みを消したストーリーの分を忘れる。また開いたときに、もう一度知らせる */
export const forgetStory = (memory: InboxMemory, story: StoryId): InboxMemory =>
  Object.fromEntries(Object.entries(memory).filter(([id]) => !id.startsWith(unlockPrefix(story))))
