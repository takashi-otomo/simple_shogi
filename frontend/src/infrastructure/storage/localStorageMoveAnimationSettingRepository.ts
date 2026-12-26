import type { MoveAnimationSettingRepository } from '../../application/ports/moveAnimation'

export const MOVE_ANIMATION_STORAGE_KEY = 'shogi_move_animation_v1'

export function createLocalStorageMoveAnimationSettingRepository(
  storage: Storage = window.localStorage
): MoveAnimationSettingRepository {
  return {
    load() {
      try {
        return storage.getItem(MOVE_ANIMATION_STORAGE_KEY) !== 'false'
      } catch {
        return true
      }
    },
    save(enabled) {
      try {
        storage.setItem(MOVE_ANIMATION_STORAGE_KEY, String(enabled))
      } catch {
        // 保存できなくても表示の切り替え自体は続ける
      }
    }
  }
}
