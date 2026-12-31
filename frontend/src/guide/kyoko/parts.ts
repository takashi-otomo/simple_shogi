import base from './parts/base.webp'
import lidLeft from './parts/lid-0.webp'
import lidRight from './parts/lid-1.webp'
import a from './parts/mouth-a.webp'
import e from './parts/mouth-e.webp'
import i from './parts/mouth-i.webp'
import n from './parts/mouth-n.webp'
import o from './parts/mouth-o.webp'
import u from './parts/mouth-u.webp'

/** 部品の絵。docs/guide-character-motion/kyoko/parts.py が、もとの絵から切り出す */
const URLS = { base, lidLeft, lidRight, a, e, i, n, o, u }
export type KyokoParts = Record<keyof typeof URLS, HTMLImageElement>

/** もとの絵の一辺。以下の位置はすべて、この中の画素 */
export const SIZE = 1024
/** 画面に出す範囲（頭の上から、胸の下まで） */
export const VIEW = { x: 63, y: 116, size: 900 }
/** 差し替える目と口を含む範囲 */
export const FACE = { x: 404, y: 356, w: 220, h: 256 }
/** 口の絵が入る範囲 */
export const MOUTH = { x: 436, y: 480, w: 158, h: 88 }

type Cubic = readonly [number, number, number, number]
/** まぶた。open と closed は、まつげの線の高さを、目の中央からの横の距離の 3 次式で表したもの */
export const LIDS: readonly {
  part: 'lidLeft' | 'lidRight'
  x0: number
  x1: number
  open: Cubic
  closed: Cubic
}[] = [
  {
    part: 'lidLeft',
    x0: 414,
    x1: 496,
    open: [-0.00011, 0.012089, 0.207627, 379.506634],
    closed: [8.7e-5, -0.008658, -0.061363, 404.553322]
  },
  {
    part: 'lidRight',
    x0: 530,
    x1: 612,
    open: [-1e-5, 0.014152, -0.093129, 379.855958],
    closed: [-1.7e-5, -0.009248, -0.028816, 404.807877]
  }
]
/** まぶたの絵の、上端と高さ */
export const LID_TOP = 364
export const LID_HEIGHT = 60

let loading: Promise<KyokoParts> | undefined

/** 部品を読み込む。1 回だけ読み、失敗したら次の機会に読み直す */
export function loadParts(): Promise<KyokoParts> {
  loading ??= Promise.all(
    Object.entries(URLS).map(async ([name, src]) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return [name, image] as const
    })
  ).then(
    (entries) => Object.fromEntries(entries) as KyokoParts,
    (error: unknown) => {
      loading = undefined
      throw error
    }
  )
  return loading
}
