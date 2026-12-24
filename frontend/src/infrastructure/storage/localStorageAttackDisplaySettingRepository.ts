import type { AttackDisplaySettingRepository } from '../../application/ports/attackDisplay'

export const ATTACK_DISPLAY_STORAGE_KEY = 'shogi_attack_display_v1'

export function createLocalStorageAttackDisplaySettingRepository(
  storage: Storage = window.localStorage
): AttackDisplaySettingRepository {
  return {
    load() {
      try {
        return storage.getItem(ATTACK_DISPLAY_STORAGE_KEY) === 'true'
      } catch {
        return false
      }
    },
    save(shown) {
      try {
        storage.setItem(ATTACK_DISPLAY_STORAGE_KEY, String(shown))
      } catch {
        // 保存できなくても表示の切り替え自体は続ける
      }
    }
  }
}
