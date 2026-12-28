import type { CpuCharacter, StoryId } from '../character'

/** 人物の表に、ストーリーと自分の id を付ける。書いた順のまま並ぶ */
export const defineMembers = <Id extends string>(
  story: StoryId,
  members: Readonly<Record<Id, Omit<CpuCharacter, 'story' | 'id'>>>
): Readonly<Record<Id, CpuCharacter>> =>
  Object.fromEntries(
    Object.entries<Omit<CpuCharacter, 'story' | 'id'>>(members).map(([id, member]) => [
      id,
      { story, id, ...member }
    ])
  ) as Record<Id, CpuCharacter>
