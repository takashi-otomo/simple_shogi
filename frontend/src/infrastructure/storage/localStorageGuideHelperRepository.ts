import {
  GUIDE_HELPER_IDS,
  type GuideHelperId,
  type GuideHelperRepository
} from '../../application/ports/guideHelper'

export const GUIDE_HELPER_STORAGE_KEY = 'shogi_guide_helper_v1'
export const GUIDE_HELPER_RESTING_STORAGE_KEY = 'shogi_guide_helper_resting_v1'
const DEFAULT_HELPER: GuideHelperId = 'itoha'

export function createLocalStorageGuideHelperRepository(
  storage: Storage = window.localStorage
): GuideHelperRepository {
  return {
    load() {
      try {
        const saved = storage.getItem(GUIDE_HELPER_STORAGE_KEY)
        return GUIDE_HELPER_IDS.find((id) => id === saved) ?? DEFAULT_HELPER
      } catch {
        return DEFAULT_HELPER
      }
    },
    save(id) {
      try {
        storage.setItem(GUIDE_HELPER_STORAGE_KEY, id)
      } catch {
        // 保存できなくても、交代は続ける
      }
    },
    loadResting() {
      try {
        return storage.getItem(GUIDE_HELPER_RESTING_STORAGE_KEY) === 'true'
      } catch {
        return false
      }
    },
    saveResting(resting) {
      try {
        storage.setItem(GUIDE_HELPER_RESTING_STORAGE_KEY, String(resting))
      } catch {
        // 保存できなくても、開いている間は休ませる
      }
    }
  }
}
