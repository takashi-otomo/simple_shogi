/** CPU どうしの対局の観戦の決まり: 両方の側の CPU、打ち切り、進める間 */
import { storyTerms } from '../domain/settings/storyTerms'
import type { CpuLevel } from '../domain/cpu/levels'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { Game } from '../domain/game/game'
import type { GameSettings, WatchSpeed } from '../domain/settings/types'
import type { Player } from '../domain/shogi/types'

/** 観戦の両方の CPU。指す側は欄の名前で決まるので、持たない */
export type CpuWatch = Readonly<Record<Player, Omit<CpuOpponent, 'side'>>>

/** 対局の CPU。人と指す相手、観戦の両方、人どうし（null）のどれか 1 つ */
export type SessionCpu = CpuOpponent | CpuWatch | null

export const isWatch = (cpu: SessionCpu | undefined): cpu is CpuWatch => !!cpu && 'sente' in cpu

/** player の側の CPU。人が指す側なら null */
export function cpuOf(cpu: SessionCpu, player: Player): CpuOpponent | null {
  if (isWatch(cpu)) return { side: player, ...cpu[player] }
  return cpu?.side === player ? cpu : null
}

/** 観戦が長く続くときに、打ち切る手数 */
export const WATCH_MOVE_LIMIT = 256

/** 観戦を手数の上限で打ち切ったか。対局の終局ではないので、記録は作らない */
export const isWatchOver = ({ game, cpu }: { game: Game; cpu: SessionCpu }): boolean =>
  isWatch(cpu) && game.status === 'playing' && game.kifu.length >= WATCH_MOVE_LIMIT

/** 1 手ごとの最短の間（ミリ秒）。考える時間がこれより長い手は、考え終わってから指す */
export const WATCH_WAIT_MS: Readonly<Record<WatchSpeed, number>> = {
  slow: 3000,
  normal: 1500,
  fast: 700
}

/**
 * 対局に使う設定。観戦は平手・持ち時間なしだけ、ストーリーは縛りで決まった条件だけで指す。
 * 選んであった内容は保存に残すため、ここで外す
 * @param level ストーリーの相手のレベル。駒落ちの縛りで、落とす駒が決まる
 */
export function settingsInPlay(settings: GameSettings, level: CpuLevel = 1): GameSettings {
  if (settings.opponent === 'cpu' && settings.mode === 'story') {
    return { ...settings, ...storyTerms(settings.challenge, level) }
  }
  if (settings.opponent !== 'watch') return settings
  return { ...settings, handicap: null, timeControl: { mainSeconds: 0, byoyomiSeconds: 0 } }
}
