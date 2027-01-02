import type { GuideHelperId } from '../../application/ports/guideHelper'
import { FullbodyRig } from '../fullbody/FullbodyRig'
import { hasPictures, preloadEngine } from '../fullbody/loadEngine'
import { NARU_HELLO, NARU_NAME, NARU_TALKS } from '../fullbody/talks'
import { ItohaRig } from '../itoha/ItohaRig'
import { loadParts as loadItoha } from '../itoha/parts'
import { ITOHA_HELLO, ITOHA_TALKS } from '../itoha/talks'
import { KyokoRig } from '../kyoko/KyokoRig'
import { loadParts as loadKyoko } from '../kyoko/parts'
import { KYOKO_HELLO, KYOKO_TALKS } from '../kyoko/talks'
import type { HelperLine, HelperRig, HelperTalk } from './types'

/** 「遊び方」の左下にいる案内役 */
export interface Helper {
  id: GuideHelperId
  /** 画面での呼び名 */
  name: string
  /** 交代したときの名乗り */
  hello: HelperLine
  /** 図の id ごとの説明 */
  talks: Readonly<Record<string, HelperTalk>>
  /** 絵を先に読んでおく */
  preload: () => Promise<unknown>
  /** 枠から出て、全身で立てるか */
  stands?: boolean
  createRig: (canvas: HTMLCanvasElement, animates: boolean) => HelperRig
}

export const HELPERS: Readonly<Record<Exclude<GuideHelperId, 'naru'>, Helper>> = {
  itoha: {
    id: 'itoha',
    name: 'イトハ',
    hello: ITOHA_HELLO,
    talks: ITOHA_TALKS,
    preload: loadItoha,
    createRig: (canvas, animates) => new ItohaRig(canvas, animates)
  },
  kyoko: {
    id: 'kyoko',
    name: '京子さん',
    hello: KYOKO_HELLO,
    talks: KYOKO_TALKS,
    preload: loadKyoko,
    createRig: (canvas, animates) => new KyokoRig(canvas, animates)
  }
}

/** 全身で動く案内役 */
const NARU: Helper = {
  id: 'naru',
  name: NARU_NAME,
  hello: NARU_HELLO,
  talks: NARU_TALKS,
  preload: preloadEngine,
  stands: true,
  createRig: (canvas, animates) => new FullbodyRig(canvas, animates)
}

/** いま選べる案内役。交代する順に並べる */
export const availableHelpers = (): readonly Helper[] => [
  HELPERS.itoha,
  HELPERS.kyoko,
  // 絵はリポジトリにないので、差し込んで有効にしたときだけ出す。有効にしないビルドには、せりふも入らない
  ...(import.meta.env.VITE_GUIDE_NARU === 'on' && hasPictures() ? [NARU] : [])
]

/** 覚えていた案内役。いまは選べない人なら、イトハにする */
export const findHelper = (id: GuideHelperId | undefined): Helper =>
  availableHelpers().find((helper) => helper.id === id) ?? HELPERS.itoha

/** 交代する相手 */
export function nextHelper({ id }: Helper): Helper {
  const helpers = availableHelpers()
  return helpers[(helpers.findIndex((helper) => helper.id === id) + 1) % helpers.length]
}
