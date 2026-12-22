import type { SoundSettingRepository } from '../../application/ports/sound'

export const SOUND_STORAGE_KEY = 'shogi_sound_v1'

export function createLocalStorageSoundSettingRepository(
  storage: Storage = window.localStorage
): SoundSettingRepository {
  return {
    load() {
      try {
        return storage.getItem(SOUND_STORAGE_KEY) !== 'false'
      } catch {
        return true
      }
    },
    save(enabled) {
      try {
        storage.setItem(SOUND_STORAGE_KEY, String(enabled))
      } catch {
        // 保存できなくても音の切り替え自体は続ける
      }
    }
  }
}
