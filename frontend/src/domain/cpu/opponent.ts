/** 対局の相手の CPU と、その呼び名 */
import type { Player } from '../shogi/types'
import type { Challenge } from './challenge'
import type { CpuCharacter } from './character'
import type { CpuLevel } from './levels'
import type { CpuStyle } from './style'
import type { CpuTaste } from './taste'

export interface CpuOpponent {
  /** CPU が指す側 */
  readonly side: Player
  readonly level: CpuLevel
  /** 戦法のクセ。駒落ちで、使える戦法がなければ null */
  readonly style: CpuStyle | null
  /** 好きな手のクセ。レベルを変えても変わらない */
  readonly taste?: CpuTaste
  /** 相手の人物。いなければ null。対局の記録には入れない */
  readonly character?: CpuCharacter | null
  /** ストーリーの対局。待ったを使えない。対局の記録には入れない */
  readonly inStory?: true
  /** ストーリーの縛り。なければ省く。対局の記録には入れない */
  readonly challenge?: Challenge
}

const STYLE_NAMES: Readonly<Record<CpuStyle, string>> = {
  bougin: '棒銀',
  yagura: '矢倉',
  shikenbisha: '四間飛車',
  'ibisha-anaguma': '居飛車穴熊',
  gangi: '雁木',
  sangenbisha: '三間飛車',
  hayakurigin: '早繰り銀',
  mukaibisha: '向かい飛車',
  'gokigen-nakabisha': 'ゴキゲン中飛車',
  migishikenbisha: '右四間飛車',
  'kakukoukan-shikenbisha': '角交換四間飛車',
  'shikenbisha-anaguma': '四間飛車穴熊'
}

export const styleName = (style: CpuStyle): string => STYLE_NAMES[style]

/** 「CPU レベル 3」。帯や対局履歴のような狭い所で使う */
export const cpuShortName = ({ level }: Pick<CpuOpponent, 'level'>): string => `CPU レベル ${level}`

/** 「CPU（棒銀・レベル 3）」、クセがなければ「CPU（レベル 3）」。棋譜の対局者名に使う */
export const cpuFullName = ({ level, style }: Pick<CpuOpponent, 'level' | 'style'>): string =>
  `CPU（${style ? `${styleName(style)}・` : ''}レベル ${level}）`
