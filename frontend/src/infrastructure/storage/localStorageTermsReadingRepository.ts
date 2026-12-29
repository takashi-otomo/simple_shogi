import type { TermsReadingRepository } from '../../application/ports/termsReading'

export const TERMS_STORAGE_KEY = 'shogi_terms_v1'

export function createLocalStorageTermsReadingRepository(
  storage: Storage = window.localStorage
): TermsReadingRepository {
  return {
    load() {
      try {
        return storage.getItem(TERMS_STORAGE_KEY)
      } catch {
        return null
      }
    },
    save(version) {
      try {
        storage.setItem(TERMS_STORAGE_KEY, version)
      } catch {
        // 保存できなくても遊べる。次に開いたときに、もう一度読んでもらう
      }
    }
  }
}
