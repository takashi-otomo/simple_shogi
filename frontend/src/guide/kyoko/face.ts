import { clamp, lerp } from '../helper/motion'
import type { LipWeights } from './lips'
import type { MouthPainter } from './mouth'
import { FACE, LID_HEIGHT, LID_TOP, LIDS, MOUTH, SIZE, type KyokoParts } from './parts'

/** 目と口を描き入れる canvas の一辺。縮小しても粗くならないよう、2 の累乗にして mipmap を使う */
export const FACE_PIXELS = 512
/** まぶたを下ろすときの、1 列の幅 */
const COLUMN = 0.5
/** まぶたの折り目の上端 */
const CREASE = 370

const cubic = ([a, b, c, d]: readonly [number, number, number, number], x: number) =>
  ((a * x + b) * x + c) * x + d

/** 目と口を描き入れた、顔の中ほどの絵を作る。lid は、まぶたの閉じ具合 */
export function drawFace(
  canvas: HTMLCanvasElement,
  parts: KyokoParts,
  mouth: MouthPainter | null,
  weights: LipWeights,
  lid: number
) {
  const context = canvas.getContext('2d')
  if (!context) return
  const [sx, sy] = [canvas.width / FACE.w, canvas.height / FACE.h]
  context.setTransform(sx, 0, 0, sy, -FACE.x * sx, -FACE.y * sy)
  context.imageSmoothingQuality = 'high'
  context.drawImage(parts.base, 0, 0, SIZE, SIZE)
  if (mouth && weights.n < 0.995) {
    mouth.paint(weights)
    context.drawImage(mouth.canvas, MOUTH.x, MOUTH.y, MOUTH.w, MOUTH.h)
  }
  if (lid > 0.03) for (const eye of LIDS) drawLid(context, parts[eye.part], eye, lid)
  context.globalAlpha = 1
}

/** まぶたを、縮めた所から 1 列ずつ下ろす。目の端は、閉じた目の絵へ早めに切り替える */
function drawLid(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  { x0, x1, open, closed }: (typeof LIDS)[number],
  lid: number
) {
  const scale = image.width / (x1 - x0)
  const early = clamp((lid - 0.2) / 0.35, 0, 1)
  for (let x = x0; x < x1; x += COLUMN) {
    const inside = clamp((Math.min(x - x0, x1 - x) - 13) / 13, 0, 1)
    const from = (x - x0) * scale
    if (inside > 0) {
      const d = x - (x0 + x1) / 2
      const bottom = cubic(closed, d) + 2.5
      const top = Math.min(bottom, cubic(open, d) + 1)
      const height = (bottom - CREASE) * scale
      context.globalAlpha = inside
      context.drawImage(
        image,
        from,
        (CREASE - LID_TOP) * scale,
        COLUMN * scale,
        height,
        x,
        CREASE,
        COLUMN,
        lerp(top, bottom, lid) - CREASE
      )
    }
    if (inside < 1 && early > 0) {
      context.globalAlpha = (1 - inside) * early
      context.drawImage(
        image,
        from,
        0,
        COLUMN * scale,
        image.height,
        x,
        LID_TOP,
        COLUMN,
        LID_HEIGHT
      )
    }
  }
  if (lid > 0.75) {
    context.globalAlpha = (lid - 0.75) / 0.25
    context.drawImage(image, x0, LID_TOP, x1 - x0, LID_HEIGHT)
  }
}
