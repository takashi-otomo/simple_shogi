import cheer from './parts/cheer.webp'
import happy from './parts/happy.webp'
import joy from './parts/joy.webp'
import smile from './parts/mouth-wide.webp'
import nose from './parts/nose.webp'
import point from './parts/point.webp'
import pupil from './parts/pupil.webp'
import ring from './parts/ring.webp'
import show from './parts/show.webp'
import talk from './parts/talk.webp'
import think from './parts/think.webp'
import type { HelperPose } from '../helper/types'

/** 部品の絵。docs/guide-character-motion/prototype/parts.py が、もとの絵から切り出す */
const URLS = { cheer, happy, joy, nose, point, pupil, ring, show, smile, talk, think }
export type Parts = Record<keyof typeof URLS, HTMLImageElement>

/** もとの絵の 1 コマの大きさ。以下の位置はすべて、このコマの中の画素 */
export const CELL = 512

type Point = readonly [number, number]
interface PosePlace {
  /** 鼻の上端 */
  nose: Point
  /** 左右の目の上端の中央 */
  eyes: readonly [Point, Point]
  /** 顔の色 */
  skin: readonly [number, number, number]
}

/** 姿ごとの目鼻の位置と顔の色。parts.py が書き出す parts.json の値 */
export const POSES: Record<HelperPose, PosePlace> = {
  talk: {
    nose: [257, 305],
    eyes: [
      [210, 257],
      [302, 257]
    ],
    skin: [251, 238, 225]
  },
  point: {
    nose: [258, 305],
    eyes: [
      [211, 257],
      [302, 257]
    ],
    skin: [251, 238, 225]
  },
  think: {
    nose: [258, 308],
    eyes: [
      [211, 259],
      [303, 257]
    ],
    skin: [251, 238, 225]
  },
  cheer: {
    nose: [257, 307],
    eyes: [
      [210, 259],
      [302, 259]
    ],
    skin: [251, 238, 225]
  },
  joy: {
    nose: [257, 308],
    eyes: [
      [212, 262],
      [302, 262]
    ],
    skin: [247, 236, 219]
  },
  show: {
    nose: [258, 315],
    eyes: [
      [211, 262],
      [303, 262]
    ],
    skin: [249, 238, 221]
  }
}

/** 目の上端・鼻の上端から見た、部品の位置と大きさ */
export const PLACES = {
  ring: { dx: -32, dy: -4, w: 64, h: 62 },
  pupil: { dx: -21, dy: 1, w: 44, h: 55 },
  happy: { dx: -32, dy: 12, w: 64, h: 32 },
  nose: { dx: -14, dy: -4, w: 28, h: 23 },
  smile: { dx: -26, dy: 18, w: 52, h: 28 }
} as const

/** 鼻の上端から、口の上端まで */
export const MOUTH_TOP = 18
export const INK = 'rgb(44, 27, 14)'
export const MOUTH_COLOR = '#e99f8b'

let loading: Promise<Parts> | undefined

/** 部品を読み込む。1 回だけ読み、失敗したら次の機会に読み直す */
export function loadParts(): Promise<Parts> {
  loading ??= Promise.all(
    Object.entries(URLS).map(async ([name, src]) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return [name, image] as const
    })
  ).then(
    (entries) => Object.fromEntries(entries) as Parts,
    (error: unknown) => {
      loading = undefined
      throw error
    }
  )
  return loading
}
