import { FullbodyRig } from '../fullbody/FullbodyRig'
import type { Framing } from '../fullbody/views'
import type { HelperRig } from '../helper/types'
import { METER } from './engine/scale'
import type { ModelFiles } from './models'

/** 3D の人物。全員が大人の設定。長さは m */
export interface Person {
  /** 枠に映す範囲の上の端と幅 */
  readonly bust: { readonly top: number; readonly width: number }
  /** 目の高さ */
  readonly eye: number
  /** 前の短い衣装か。浅くしゃがみ、足をそろえて跳ぶ */
  readonly short: boolean
}

export const WITCH: Person = { bust: { top: 1.75, width: 0.46 }, eye: 1.52, short: true }
export const DEVIL: Person = { bust: { top: 1.79, width: 0.46 }, eye: 1.52, short: false }
export const MOON: Person = { bust: { top: 1.81, width: 0.46 }, eye: 1.52, short: false }

/** 高さは床から上へ、絵は下へ測る。足の下に 5 cm、頭の上に跳ぶ分をあける */
const framingOf = ({ bust }: Person): Framing => ({
  center: 0,
  feet: 0.05 * METER,
  height: 2.1 * METER,
  bust: { top: -bust.top * METER, width: bust.width * METER }
})

/** three.js とモデルは大きいので、選んだときに読む */
const loadEngine = () => import('./engine/Avatar')

export const preloadPerson = async (files: ModelFiles) => (await loadEngine()).preload(files)

/** 枠・せり・影の扱いは、ナルと同じ */
export const createPersonRig = (
  person: Person,
  files: ModelFiles,
  canvas: HTMLCanvasElement,
  animates: boolean
): HelperRig =>
  new FullbodyRig(
    canvas,
    animates,
    async () => {
      const { create } = await loadEngine()
      return { create: (at, views) => create(person, files, at, views) }
    },
    framingOf(person)
  )
