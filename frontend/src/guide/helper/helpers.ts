import type { GuideHelperId } from '../../application/ports/guideHelper'
import { ItohaRig } from '../itoha/ItohaRig'
import { loadParts as loadItoha } from '../itoha/parts'
import { ITOHA_HELLO, ITOHA_TALKS } from '../itoha/talks'
import itohaSilhouette from '../itoha/parts/silhouette.webp'
import { KyokoRig } from '../kyoko/KyokoRig'
import { loadParts as loadKyoko } from '../kyoko/parts'
import { KYOKO_HELLO, KYOKO_TALKS } from '../kyoko/talks'
import kyokoSilhouette from '../kyoko/parts/silhouette.webp'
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
  /** 休んでいるときの影。透明度だけを使い、色は CSS で付ける */
  silhouette: string
  /** 絵を先に読んでおく */
  preload: () => Promise<unknown>
  createRig: (canvas: HTMLCanvasElement, animates: boolean) => HelperRig
}

export const HELPERS: Readonly<Record<GuideHelperId, Helper>> = {
  itoha: {
    id: 'itoha',
    name: 'イトハ',
    hello: ITOHA_HELLO,
    talks: ITOHA_TALKS,
    silhouette: itohaSilhouette,
    preload: loadItoha,
    createRig: (canvas, animates) => new ItohaRig(canvas, animates)
  },
  kyoko: {
    id: 'kyoko',
    name: '京子さん',
    hello: KYOKO_HELLO,
    talks: KYOKO_TALKS,
    silhouette: kyokoSilhouette,
    preload: loadKyoko,
    createRig: (canvas, animates) => new KyokoRig(canvas, animates)
  }
}

/** 交代する相手 */
export const nextHelper = ({ id }: Helper): Helper => HELPERS[id === 'itoha' ? 'kyoko' : 'itoha']
