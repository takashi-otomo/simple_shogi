import type { Notice, NoticeBoard } from '../../application/ports/noticeBoard'

const isNotice = (value: unknown): value is Notice => {
  if (typeof value !== 'object' || value === null) return false
  const { id, text, important } = value as Record<string, unknown>
  return typeof id === 'string' && typeof text === 'string' && typeof important === 'boolean'
}

export const browserNoticeBoard: NoticeBoard = {
  async load() {
    try {
      const response = await fetch('/api/notices', { signal: AbortSignal.timeout(10_000) })
      if (!response.ok) return []
      const { notices } = (await response.json()) as { notices?: unknown }
      return Array.isArray(notices) ? notices.filter(isNotice) : []
    } catch {
      // お知らせが読めなくても、対局はできる
      return []
    }
  }
}
