import { FIGURE } from './figure'
import type { Silhouette } from './Grid'
import { buildMesh, type Layer, type Mesh } from './mesh'
import {
  MOUTHS,
  type Edges,
  type Eyes,
  type Figure,
  type Mouth,
  type Point,
  type Rect
} from './types'

/** 部品の絵と、余白を切る前の絵の中での左上の位置。公開用の組み立てでだけ差し込む（なければ空） */
const URLS = import.meta.glob<string>('../parts/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})
const CORNERS = import.meta.glob<Record<string, Point>>('../parts/corners.json', {
  eager: true,
  import: 'default'
})

/** 描くのに使うもの。人物ごとに 1 回だけ作る */
export interface Pictures {
  /** パーツを 1 枚に詰めた絵 */
  readonly atlas: HTMLCanvasElement
  readonly mesh: Mesh
  /** 目（左・右）と口の差し替え */
  readonly eyes: Readonly<Record<Eyes, readonly HTMLCanvasElement[]>>
  readonly mouths: Readonly<Record<Mouth, HTMLCanvasElement>>
}

interface Picture {
  readonly image: HTMLImageElement
  readonly corner: Point
}

let loaded: Promise<Pictures> | null = null
export const loadPictures = () =>
  (loaded ??= prepare(FIGURE).catch((error: unknown) => {
    // 次に開いたときに、読み直せるようにする
    loaded = null
    throw error
  }))

async function read(name: string): Promise<[string, Picture]> {
  const url = URLS[`../parts/${name}.webp`]
  const corner = Object.values(CORNERS)[0]?.[name]
  if (!url || !corner) throw new Error(`絵がない: ${name}`)
  const image = new Image()
  image.src = url
  await image.decode()
  return [name, { image, corner }]
}

async function prepare(figure: Figure): Promise<Pictures> {
  const { painted, eyes, feather } = figure.face
  const names = new Set([
    ...figure.parts.map(({ img }) => img),
    ...Object.values(painted.eyes),
    ...Object.values(painted.mouths)
  ])
  const pictures = new Map(await Promise.all([...names].map(read)))
  const patch = (name: string, edges: Edges) => softPatch(pictures.get(name)!, edges, feather)
  const { atlas, layers } = pack(figure, pictures)
  return {
    atlas,
    mesh: buildMesh(figure, layers),
    eyes: {
      half: eyes.map((edges) => patch(painted.eyes.half, edges)),
      closed: eyes.map((edges) => patch(painted.eyes.closed, edges)),
      joy: eyes.map((edges) => patch(painted.eyes.joy, edges))
    },
    mouths: Object.fromEntries(
      MOUTHS.map((mouth) => [mouth, patch(painted.mouths[mouth], painted.mouthBox)])
    ) as Record<Mouth, HTMLCanvasElement>
  }
}

function makeCanvas(width: number, height: number, readBack = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: readBack })! }
}

const GAP = 8
const MAX_WIDTH = 2048
/** 縮めてもちらつかないよう、2 のべき乗の大きさにする */
const powerOfTwo = (n: number) => 2 ** Math.ceil(Math.log2(n))

/** パーツの絵を、1 枚に詰める */
function pack(figure: Figure, pictures: ReadonlyMap<string, Picture>) {
  let [x, y, rowHeight, width] = [GAP, GAP, 0, 0]
  const placed = figure.parts.map((part) => {
    const { image, corner } = pictures.get(part.img)!
    const silhouette = measure(image, corner)
    const [left, top, w, h] = silhouette.box
    if (x + w + GAP > MAX_WIDTH) {
      x = GAP
      y += rowHeight + GAP
      rowHeight = 0
    }
    const at: Point = [x, y]
    x += w + GAP
    rowHeight = Math.max(rowHeight, h)
    width = Math.max(width, x)
    const layer: Layer = { ...silhouette, part, shift: [at[0] - left, at[1] - top] }
    return { layer, image, corner, at }
  })
  const { canvas, ctx } = makeCanvas(powerOfTwo(width), powerOfTwo(y + rowHeight + GAP))
  for (const { layer, image, corner, at } of placed) {
    const [left, top, w, h] = layer.box
    ctx.drawImage(image, left - corner[0], top - corner[1], w, h, ...at, w, h)
  }
  return { atlas: canvas, layers: placed.map(({ layer }) => layer) }
}

/** 絵のある範囲と、不透明度を調べる */
function measure(image: HTMLImageElement, [left, top]: Point): Silhouette {
  const { naturalWidth: width, naturalHeight: height } = image
  const { canvas, ctx } = makeCanvas(width, height, true)
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, width, height)
  // Safari は、手放した canvas をすぐには片付けない
  canvas.width = canvas.height = 0
  let [x0, y0, x1, y1] = [width, height, 0, 0]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  const box: Rect = [left + x0, top + y0, x1 + 1 - x0, y1 + 1 - y0]
  const alpha = new Uint8Array(box[2] * box[3])
  for (let y = 0; y < box[3]; y++)
    for (let x = 0; x < box[2]; x++)
      alpha[y * box[2] + x] = data[((y + y0) * width + x + x0) * 4 + 3]
  return { box, alpha }
}

/** 目や口のまわりを、ふちをぼかして切り出す */
function softPatch({ image, corner }: Picture, [x0, y0, x1, y1]: Edges, feather: number) {
  const width = x1 - x0
  const height = y1 - y0
  // 四角そのものは外に置き、ぼけた影だけを落とす
  const mask = makeCanvas(width, height)
  mask.ctx.shadowColor = '#000'
  mask.ctx.shadowBlur = feather
  mask.ctx.shadowOffsetX = 1000
  const inset = feather * 1.5
  mask.ctx.fillRect(inset - 1000, inset, width - inset * 2, height - inset * 2)
  const { canvas, ctx } = makeCanvas(width, height)
  ctx.drawImage(image, corner[0] - x0, corner[1] - y0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask.canvas, 0, 0)
  return canvas
}
