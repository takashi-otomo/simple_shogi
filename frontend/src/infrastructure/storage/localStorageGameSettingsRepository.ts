import { normalizeSettings } from '../../domain/settings/settings'
import type { GameSettingsRepository } from '../../domain/settings/gameSettingsRepository'

export const SETTINGS_STORAGE_KEY = 'shogi_game_settings_v1'

export function createLocalStorageGameSettingsRepository(
  storage: Storage = window.localStorage
): GameSettingsRepository {
  return {
    load() {
      try {
        const raw = storage.getItem(SETTINGS_STORAGE_KEY)
        return normalizeSettings(raw === null ? null : JSON.parse(raw))
      } catch {
        return normalizeSettings(null)
      }
    },
    save(settings) {
      try {
        storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalizeSettings(settings)))
      } catch {
        // 保存できなくても対局は続けられる
      }
    }
  }
}
