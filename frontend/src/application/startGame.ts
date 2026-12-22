import type { GameSettings } from '../domain/settings/types'
import type { AppServices } from './appServices'

/** 対局を始めるときの設定と開始時刻を決める。設定を選んだときだけ保存する */
export function startGame(
  {
    settings,
    clock
  }: { settings: Pick<AppServices['settings'], 'save'> } & Pick<AppServices, 'clock'>,
  { current, chosen }: { current: GameSettings; chosen?: GameSettings }
): { settings: GameSettings; startedAt: Date } {
  if (chosen) settings.save(chosen)
  return { settings: chosen ?? current, startedAt: clock.now() }
}
