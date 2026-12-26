import type { AppServices } from '../application/appServices'
import { createWebAudioSoundPlayer } from '../infrastructure/audio/webAudioSoundPlayer'
import { createWorkerCpuPlayer } from '../infrastructure/cpu/workerCpuPlayer'
import { createWorkerPositionAnalyst } from '../infrastructure/cpu/workerPositionAnalyst'
import { createBrowserFileSaver, createClipboardWriter } from '../infrastructure/browser/kifuOutput'
import { createLocalStorageAttackDisplaySettingRepository } from '../infrastructure/storage/localStorageAttackDisplaySettingRepository'
import { createLocalStorageMoveAnimationSettingRepository } from '../infrastructure/storage/localStorageMoveAnimationSettingRepository'
import { createLocalStorageGameRecordRepository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { createLocalStorageGameSettingsRepository } from '../infrastructure/storage/localStorageGameSettingsRepository'
import { createLocalStorageSoundSettingRepository } from '../infrastructure/storage/localStorageSoundSettingRepository'
import { createLocalStorageTsumeBestTimeRepository } from '../infrastructure/storage/localStorageTsumeBestTimeRepository'

/** ブラウザで動かすときの実装を選ぶ */
export function createBrowserServices(): AppServices {
  return {
    records: createLocalStorageGameRecordRepository(),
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
    random: Math.random
  }
}
