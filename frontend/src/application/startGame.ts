import type { GameSettings } from '../domain/settings/types'
import type { AppServices } from './appServices'

/** 選んだ設定を保存し、開始時刻を決める */
export function startGame(
  {
    settings,
    clock
  }: { settings: Pick<AppServices['settings'], 'save'> } & Pick<AppServices, 'clock'>,
  chosen: GameSettings
): { settings: GameSettings; startedAt: Date } {
  settings.save(chosen)
  return { settings: chosen, startedAt: clock.now() }
}
