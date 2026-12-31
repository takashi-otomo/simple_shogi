import type { AppServices } from '../application/appServices'
import { PUBLIC_STORY_IDS } from '../domain/cpu/story'
import { createWebAudioSoundPlayer } from '../infrastructure/audio/webAudioSoundPlayer'
import { createWorkerCpuPlayer } from '../infrastructure/cpu/workerCpuPlayer'
import { createWorkerPositionAnalyst } from '../infrastructure/cpu/workerPositionAnalyst'
import { createGoogleAnalytics } from '../infrastructure/browser/googleAnalytics'
import { createInvitationSender } from '../infrastructure/browser/invitationSender'
import { createBrowserFileSaver, createClipboardWriter } from '../infrastructure/browser/kifuOutput'
import { browserNoticeBoard } from '../infrastructure/online/browserNoticeBoard'
import { createBrowserOnlineRooms } from '../infrastructure/online/browserOnlineRooms'
import { openStoryReferee } from '../infrastructure/online/browserStoryReferee'
import { createBrowserTsumeTally } from '../infrastructure/online/browserTsumeTally'
import { createLocalStorageAchievementRepository } from '../infrastructure/storage/localStorageAchievementRepository'
import { createLocalStorageAttackDisplaySettingRepository } from '../infrastructure/storage/localStorageAttackDisplaySettingRepository'
import { createLocalStorageInboxRepository } from '../infrastructure/storage/localStorageInboxRepository'
import { createLocalStorageMoveAnimationSettingRepository } from '../infrastructure/storage/localStorageMoveAnimationSettingRepository'
import { createLocalStorageGuideHelperRepository } from '../infrastructure/storage/localStorageGuideHelperRepository'
import { createLocalStorageGameRecordRepository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { createLocalStorageGameSettingsRepository } from '../infrastructure/storage/localStorageGameSettingsRepository'
import { createLocalStorageSoundSettingRepository } from '../infrastructure/storage/localStorageSoundSettingRepository'
import { createLocalStorageStoryProgressRepository } from '../infrastructure/storage/localStorageStoryProgressRepository'
import { createLocalStorageTermsReadingRepository } from '../infrastructure/storage/localStorageTermsReadingRepository'
import { createLocalStorageTsumeBestTimeRepository } from '../infrastructure/storage/localStorageTsumeBestTimeRepository'

const HAS_SERVER = import.meta.env.VITE_ONLINE === 'on'

/** ブラウザで動かすときの実装を選ぶ */
export function createBrowserServices(): AppServices {
  return {
    records: createLocalStorageGameRecordRepository(),
    achievements: createLocalStorageAchievementRepository(),
    storyProgress: createLocalStorageStoryProgressRepository(),
    referee: null,
    stories: PUBLIC_STORY_IDS,
    settings: createLocalStorageGameSettingsRepository(),
    tsumeBestTimes: createLocalStorageTsumeBestTimeRepository(),
    tsumeTally: HAS_SERVER ? createBrowserTsumeTally() : null,
    soundPlayer: createWebAudioSoundPlayer(),
    soundSetting: createLocalStorageSoundSettingRepository(),
    guideHelper: createLocalStorageGuideHelperRepository(),
    attackDisplay: createLocalStorageAttackDisplaySettingRepository(),
    moveAnimation: createLocalStorageMoveAnimationSettingRepository(),
    clock: { now: () => new Date() },
    clipboard: createClipboardWriter(),
    fileSaver: createBrowserFileSaver(),
    cpu: createWorkerCpuPlayer(),
    analyst: createWorkerPositionAnalyst(),
    // 開発中の操作は数えない
    usage: createGoogleAnalytics(import.meta.env.PROD ? import.meta.env.VITE_GA_ID : undefined),
    online: HAS_SERVER ? createBrowserOnlineRooms() : null,
    invitations: createInvitationSender(),
    notices: HAS_SERVER ? browserNoticeBoard : null,
    inbox: createLocalStorageInboxRepository(),
    terms: HAS_SERVER ? createLocalStorageTermsReadingRepository() : null,
    random: Math.random
  }
}

/** サーバーのある版で、勝ち進みを確かめる部品に差し替える。署名を確かめるので、画面を出す前に待つ */
export async function openGuardedProgress(): Promise<Partial<AppServices>> {
  const key = import.meta.env.VITE_STORY_KEY
  return HAS_SERVER && key ? openStoryReferee(key) : {}
}
