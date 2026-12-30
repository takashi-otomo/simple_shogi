import type { Bulletin, Notice, NoticeBoard } from '../../application/ports/noticeBoard'
import { NOTHING_HIDDEN, type Hidden } from '../../domain/cpu/cast'

const HIDDEN_KEY = 'shogi-hidden-cast'

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

const isNotice = (value: unknown): value is Notice => {
  const { id, text, important } = fieldsOf(value)
  return typeof id === 'string' && typeof text === 'string' && typeof important === 'boolean'
}

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : []

function readHidden(value: unknown): Hidden {
  const { stories, members } = fieldsOf(value)
  return { stories: strings(stories), members: strings(members) }
}

function readBulletin(value: unknown): Bulletin {
  const { notices, closed, hidden } = fieldsOf(value)
  const { match, invite } = fieldsOf(closed)
  return {
    notices: Array.isArray(notices) ? notices.filter(isNotice) : [],
    closed: { match: match === true, invite: invite === true },
    hidden: readHidden(hidden)
  }
}

export const browserNoticeBoard: NoticeBoard = {
  lastHidden() {
    try {
      return readHidden(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? 'null'))
    } catch {
      return NOTHING_HIDDEN
    }
  },
  async load() {
    let bulletin: Bulletin
    try {
      const response = await fetch('/api/notices', { signal: AbortSignal.timeout(10_000) })
      if (!response.ok) return null
      bulletin = readBulletin(await response.json())
    } catch {
      // 読めなくても、対局はできる
      return null
    }
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(bulletin.hidden))
    } catch {
      // 覚えられなくても、いまの画面には効く
    }
    return bulletin
  }
}
