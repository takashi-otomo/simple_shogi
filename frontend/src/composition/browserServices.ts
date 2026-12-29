import type { AppServices } from '../application/appServices'
import { PUBLIC_STORY_IDS } from '../domain/cpu/story'
import { createWebAudioSoundPlayer } from '../infrastructure/audio/webAudioSoundPlayer'
import { createWorkerCpuPlayer } from '../infrastructure/cpu/workerCpuPlayer'
import { createWorkerPositionAnalyst } from '../infrastructure/cpu/workerPositionAnalyst'
import { createGoogleAnalytics } from '../infrastructure/browser/googleAnalytics'
import { createBrowserFileSaver, createClipboardWriter } from '../infrastructure/browser/kifuOutput'
import { createBrowserOnlineRooms } from '../infrastructure/online/browserOnlineRooms'
import { createLocalStorageAchievementRepository } from '../infrastructure/storage/localStorageAchievementRepository'
import { createLocalStorageAttackDisplaySettingRepository } from '../infrastructure/storage/localStorageAttackDisplaySettingRepository'
import { createLocalStorageMoveAnimationSettingRepository } from '../infrastructure/storage/localStorageMoveAnimationSettingRepository'
import { createLocalStorageGameRecordRepository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { createLocalStorageGameSettingsRepository } from '../infrastructure/storage/localStorageGameSettingsRepository'
import { createLocalStorageSoundSettingRepository } from '../infrastructure/storage/localStorageSoundSettingRepository'
import { createLocalStorageStoryProgressRepository } from '../infrastructure/storage/localStorageStoryProgressRepository'
import { createLocalStorageTsumeBestTimeRepository } from '../infrastructure/storage/localStorageTsumeBestTimeRepository'

/** ブラウザで動かすときの実装を選ぶ */
export function createBrowserServices(): AppServices {
  return {
    records: createLocalStorageGameRecordRepository(),
    achievements: createLocalStorageAchievementRepository(),
    storyProgress: createLocalStorageStoryProgressRepository(),
    stories: PUBLIC_STORY_IDS,
    settings: createLocalStorageGameSettingsRepository(),
    tsumeBestTimes: createLocalStorageTsumeBestTimeRepository(),
    soundPlayer: createWebAudioSoundPlayer(),
    soundSetting: createLocalStorageSoundSettingRepository(),
    attackDisplay: createLocalStorageAttackDisplaySettingRepository(),
    moveAnimation: createLocalStorageMoveAnimationSettingRepository(),
    clock: { now: () => new Date() },
    clipboard: createClipboardWriter(),
    fileSaver: createBrowserFileSaver(),
    cpu: createWorkerCpuPlayer(),
    analyst: createWorkerPositionAnalyst(),
    // 開発中の操作は数えない
    usage: createGoogleAnalytics(import.meta.env.PROD ? import.meta.env.VITE_GA_ID : undefined),
    online: import.meta.env.VITE_ONLINE === 'on' ? createBrowserOnlineRooms() : null,
    random: Math.random
  }
}
