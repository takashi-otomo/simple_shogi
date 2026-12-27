import type { Game } from '../domain/game/game'
import { isCpuTurn } from '../application/cpuOpponent'
import { isWatch, isWatchOver, type SessionCpu } from '../application/cpuWatch'
import { sideTitle } from '../domain/shogi/handicap'
import { sideName } from './resultLabel'

/** 画面上部の手番表示 */
export function turnIndicator(
  game: Game,
  cpu: SessionCpu = null
): {
  state: 'idle' | 'turn' | 'check' | 'finished'
  label: string
  detail: string | null
} {
  if (game.status === 'idle') return { state: 'idle', label: '対局前です', detail: null }
  if (game.status === 'finished') {
    const { winner } = game.result
    const label = winner
      ? `${sideName(winner, cpu, game.handicap)}の勝ちで終わりました`
      : '千日手で引き分けになりました'
    return { state: 'finished', label, detail: null }
  }
  if (isWatchOver({ game, cpu })) {
    return { state: 'finished', label: '手数の上限で終わりました', detail: null }
  }
  const detail = `${game.kifu.length + 1}手目`
  if (game.inCheck) return { state: 'check', label: '王手されています', detail }
  // 観戦はいつも CPU の番で、止めている間もあるので、どちらの番かを出す
  if (!isWatch(cpu) && isCpuTurn({ game, cpu }))
    return { state: 'turn', label: 'CPU が考えています', detail }
  return { state: 'turn', label: `${sideTitle(game.position.turn, game.handicap)}の番です`, detail }
}
