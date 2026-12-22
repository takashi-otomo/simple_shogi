import type { Game } from '../domain/game/game'
import type { SoundKind } from './ports/sound'

/** 対局の変化で鳴らす音。指したら駒音、王手なら王手の音。待ったで手数が減ったときは鳴らさない */
export function soundForChange(before: Game, after: Game): SoundKind | null {
  if (after.kifu.length <= before.kifu.length) return null
  return after.inCheck ? 'check' : 'move'
}
