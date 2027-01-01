import type { InboxMemory, InboxRepository } from '../../application/ports/inbox'

export const INBOX_STORAGE_KEY = 'shogi_inbox_v1'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isEntry = (value: unknown): value is InboxMemory[string] =>
  isObject(value) &&
  (value.at === null || typeof value.at === 'string') &&
  typeof value.read === 'boolean'

export function createLocalStorageInboxRepository(
  storage: Storage = window.localStorage
): InboxRepository {
  return {
    load() {
      try {
        const saved: unknown = JSON.parse(storage.getItem(INBOX_STORAGE_KEY) ?? 'null')
        if (!isObject(saved)) return null
        return Object.fromEntries(
          Object.entries(saved).flatMap(([id, entry]) => (isEntry(entry) ? [[id, entry]] : []))
        )
      } catch {
        return null
      }
    },
    save(memory) {
      try {
        storage.setItem(INBOX_STORAGE_KEY, JSON.stringify(memory))
      } catch {
        // 保存できなくても遊べる。次に開いたときに、また未読になる
      }
    }
  }
}
