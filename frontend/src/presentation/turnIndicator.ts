import type { Game } from '../domain/game/game'
import { playerName } from '../domain/shogi/pieces'

/** 画面上部の手番表示 */
export function turnIndicator(game: Game): {
  state: 'idle' | 'turn' | 'check' | 'finished'
  label: string
  detail: string | null
} {
  if (game.status === 'idle') return { state: 'idle', label: '対局前です', detail: null }
  if (game.status === 'finished') {
    const { winner } = game.result
    const label = winner
      ? `${playerName(winner)}の勝ちで終わりました`
      : '千日手で引き分けになりました'
    return { state: 'finished', label, detail: null }
  }
  const detail = `${game.kifu.length + 1}手目`
  if (game.inCheck) return { state: 'check', label: '王手されています', detail }
  return { state: 'turn', label: `${playerName(game.position.turn)}の番です`, detail }
}
