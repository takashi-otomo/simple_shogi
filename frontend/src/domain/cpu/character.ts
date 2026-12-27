/** CPU の人物が持つ、本来の段階と得意の戦法。名前と口上は src/presentation/cpuCharacters.ts */
import type { Handicap } from '../shogi/handicap'
import type { Player } from '../shogi/types'
import type { CpuLevel } from './levels'
import { availableStyles, type CpuStyle } from './style'

export type CpuCharacterId = 'ginta' | 'furiko' | 'yagura' | 'kumakichi'

export interface CpuProfile {
  /** 本来の段階。選んだときの初めの値で、後から変えられる */
  readonly level: CpuLevel
  /** 得意の戦法。なければ null */
  readonly style: CpuStyle | null
}

export const CPU_PROFILES: Readonly<Record<CpuCharacterId, CpuProfile>> = {
  ginta: { level: 4, style: 'bougin' },
  furiko: { level: 4, style: 'shikenbisha' },
  yagura: { level: 7, style: 'yagura' },
  kumakichi: { level: 9, style: 'ibisha-anaguma' }
}

/** 本来の段階の低い順 */
export const CPU_CHARACTER_IDS: readonly CpuCharacterId[] = [
  'ginta',
  'furiko',
  'yagura',
  'kumakichi'
]

/** 人物を選べるようになる前の設定を読み替えるための、戦法の人物 */
const STYLE_CHARACTERS: Readonly<Record<CpuStyle, CpuCharacterId>> = {
  bougin: 'ginta',
  shikenbisha: 'furiko',
  yagura: 'yagura',
  'ibisha-anaguma': 'kumakichi'
}

export const characterOfStyle = (style: CpuStyle): CpuCharacterId => STYLE_CHARACTERS[style]

/** player の側で選べる人物。駒落ちで得意の戦法を指せない人物は除く */
export function availableCharacters(
  handicap: Handicap | null,
  player: Player
): readonly CpuCharacterId[] {
  const styles = availableStyles(handicap, player)
  return CPU_CHARACTER_IDS.filter((id) => {
    const { style } = CPU_PROFILES[id]
    return style === null || styles.includes(style)
  })
}
