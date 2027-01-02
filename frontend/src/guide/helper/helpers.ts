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
import { modelFiles } from '../three/models'
import { DEVIL_NAME, WITCH_NAME } from '../three/names'
import { createPersonRig, DEVIL, preloadPerson, WITCH, type Person } from '../three/people'
import { DEVIL_HELLO, DEVIL_TALKS } from '../three/talks/devil'
import { WITCH_HELLO, WITCH_TALKS } from '../three/talks/witch'
import { arrivedHelpers, type Achieved } from './rewards'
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
  /** 絵が大きいので、選ぶまで読まないか */
  heavy?: boolean
  createRig: (canvas: HTMLCanvasElement, animates: boolean) => HelperRig
}

export const HELPERS: Readonly<Record<'itoha' | 'kyoko', Helper>> = {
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

/** 3D の案内役。モデルを差し込んでいなければ undefined */
function inThree(person: Person, helper: Pick<Helper, 'id' | 'name' | 'hello' | 'talks'>) {
  const files = modelFiles(helper.id)
  if (!files) return undefined
  return {
    ...helper,
    preload: () => preloadPerson(files),
    stands: true,
    heavy: true,
    createRig: (canvas, animates) => createPersonRig(person, files, canvas, animates)
  } satisfies Helper
}
const witch = () =>
  inThree(WITCH, { id: 'witch', name: WITCH_NAME, hello: WITCH_HELLO, talks: WITCH_TALKS })
const devil = () =>
  inThree(DEVIL, { id: 'devil', name: DEVIL_NAME, hello: DEVIL_HELLO, talks: DEVIL_TALKS })

/**
 * いま選べる案内役。交代する順に並べる。
 * 絵とモデルはリポジトリにないので、差し込んで有効にしたときだけ出す。有効にしないビルドには、せりふも入らない
 */
export function availableHelpers(achieved: Achieved): readonly Helper[] {
  const helpers = [HELPERS.itoha, HELPERS.kyoko]
  if (import.meta.env.VITE_GUIDE_NARU === 'on' && hasPictures()) helpers.push(NARU)
  if (import.meta.env.VITE_GUIDE_3D === 'on') {
    const arrived = arrivedHelpers(achieved).map(({ id }) => id)
    const people = [witch(), ...(arrived.includes('devil') ? [devil()] : [])]
    helpers.push(...people.filter((helper) => helper !== undefined))
  }
  return helpers
}

/** 覚えていた案内役。いまは選べない人なら、イトハにする */
export const findHelper = (helpers: readonly Helper[], id: GuideHelperId | undefined): Helper =>
  helpers.find((helper) => helper.id === id) ?? HELPERS.itoha

/** 交代する相手 */
export const nextHelper = (helpers: readonly Helper[], { id }: Helper): Helper =>
  helpers[(helpers.findIndex((helper) => helper.id === id) + 1) % helpers.length]
