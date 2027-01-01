import { useEffect, useMemo, useState } from 'react'
import { forgetStory, isUnread, markRead, noteArrivals } from '../application/inbox'
import type { Clock } from '../application/ports/clock'
import type { InboxRepository } from '../application/ports/inbox'
import type { StoryId } from '../domain/cpu/character'
import type { Unlock } from '../domain/record/unlocks'
import { inboxItems, releaseId } from '../presentation/inboxText'
import { RELEASES } from '../presentation/releaseNotes'

export interface InboxSources {
  /** いま開いている解放 */
  readonly unlocks: readonly Unlock[]
  /** はじめてアプリを使う人か */
  readonly newcomer: boolean
}

/** 更新と解放の知らせ。届いた時刻と、読んだかを、ブラウザに覚える */
export function useInbox(
  repository: InboxRepository,
  clock: Clock,
  { unlocks, newcomer }: InboxSources
) {
  const [saved, setSaved] = useState(() => repository.load())
  const release = RELEASES[0]
  const memory = noteArrivals(
    saved,
    { release: releaseId(release), unlocks: unlocks.map(({ id }) => id), newcomer },
    clock.now()
  )
  // 新しく届いたら、届いた時刻が変わらないように、すぐ覚える
  if (memory !== saved) setSaved(memory)
  useEffect(() => repository.save(memory), [repository, memory])

  const items = useMemo(() => inboxItems(release, unlocks, memory), [release, unlocks, memory])
  return {
    items,
    unread: items.some(({ id }) => isUnread(memory, id)),
    /** id を省くと、全部を読んだことにする */
    read: (id?: string) => setSaved(markRead(memory, id)),
    forget: (story: StoryId) => setSaved(forgetStory(memory, story))
  }
}
