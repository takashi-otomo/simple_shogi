/** 通知の一覧に並べるものと、その文 */
import { isUnread } from '../application/inbox'
import type { InboxMemory } from '../application/ports/inbox'
import type { StoryId } from '../domain/cpu/character'
import type { Unlock } from '../domain/record/unlocks'
import { storyText } from './cpuCharacters'
import type { Release } from './releaseNotes'

export interface InboxItem {
  readonly id: string
  readonly label: '更新' | '解放'
  readonly title: string
  /** 補足。解放では、ストーリーの名前か、現れた案内役 */
  readonly detail: string | null
  /** 分からなければ null */
  readonly date: string | null
  readonly unread: boolean
  /** 押すと開くもの。リリースノート・「遊び方」・そのストーリーの設定 */
  readonly opens: 'releases' | 'guide' | { readonly story: StoryId }
}

/** 達成すると現れる、「遊び方」の案内役 */
export interface ArrivedHelper {
  readonly id: string
  readonly kind: 'helper'
  readonly name: string
}
export type Arrival = Unlock | ArrivedHelper

export const releaseId = ({ version }: Pick<Release, 'version'>): string => `release:${version}`

/** 「2026-12-31」→「2026年12月31日」 */
export function dateText(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

/** 端末の時刻での、その日 */
function dayOf(at: string): string {
  const day = new Date(at)
  return `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`
}

/** まだ正体を見せないので、レベル 20 の先の相手の名前は書かない */
function unlockText(unlock: Arrival): { title: string; detail: string } {
  if (unlock.kind === 'helper')
    return {
      title: '新しい案内役が現れました',
      detail: `「遊び方」で、${unlock.name}が案内します`
    }
  const { name } = storyText(unlock.story)
  if (unlock.kind === 'beyond') {
    return { title: 'この先の相手が現れました', detail: `${name} レベル ${unlock.level}` }
  }
  return {
    title: unlock.kind === 'master' ? '達人に挑めます' : '早指しと駒落ちに挑めます',
    detail: name
  }
}

/** 新しい順。届いた時刻の分からないものは、後ろに置く */
export function inboxItems(
  release: Release,
  unlocks: readonly Arrival[],
  memory: InboxMemory
): readonly InboxItem[] {
  const update = {
    // 版を公開した日の始まり。端末の時刻で比べる
    time: new Date(`${release.date}T00:00:00`).getTime(),
    item: {
      id: releaseId(release),
      label: '更新',
      title: `バージョン ${release.version} に更新しました`,
      detail: null,
      date: dateText(release.date),
      unread: isUnread(memory, releaseId(release)),
      opens: 'releases'
    } satisfies InboxItem
  }
  // 後に開いたものほど、先に並べる
  const opened = unlocks.toReversed().map((unlock) => {
    const at = memory[unlock.id]?.at ?? null
    const item: InboxItem = {
      id: unlock.id,
      label: '解放',
      ...unlockText(unlock),
      date: at && dayOf(at),
      unread: isUnread(memory, unlock.id),
      opens: unlock.kind === 'helper' ? 'guide' : { story: unlock.story }
    }
    return { time: at ? new Date(at).getTime() : 0, item }
  })
  return [...opened, update].sort((a, b) => b.time - a.time).map(({ item }) => item)
}
