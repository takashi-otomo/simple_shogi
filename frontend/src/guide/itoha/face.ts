import { lerp } from '../helper/motion'
import { VIEW } from './mesh'
import { CELL, INK, MOUTH_COLOR, MOUTH_TOP, PLACES, POSES, type Parts } from './parts'
import type { HelperPose } from '../helper/types'
import type { MouthShape } from '../helper/visemes'

/** 口の形: w=幅の半分, h=開き, s=上の線のたわみ（+ は下）, c=口の端の高さ */
export interface Lips {
  w: number
  h: number
  s: number
  c: number
}

export const LIPS: Record<MouthShape | 'rest' | 'flat', Lips> = {
  a: { w: 21, h: 36, s: -2, c: 5 },
  i: { w: 21, h: 9, s: 3, c: 7 },
  u: { w: 8, h: 16, s: -5, c: 15 },
  e: { w: 17, h: 19, s: 0, c: 7 },
  o: { w: 11.5, h: 25, s: -8, c: 14 },
  n: { w: 15, h: 0, s: 4, c: 10 },
  // 黙っているとき。rest はほほえみ、flat は考えているとき
  rest: { w: 24, h: 0, s: 14, c: 3 },
  flat: { w: 11, h: 0, s: 0, c: 14 }
}

export interface FaceState {
  from: HelperPose
  pose: HelperPose
  /** from から pose への切り替わり（0〜1） */
  mix: number
  /** 目線（-1〜1） */
  eye: { x: number; y: number }
  /** まぶたの閉じ具合（0〜1） */
  lid: number
  lips: Lips
}

/** 体の絵に目・鼻・口を描き入れた 1 枚を作る */
export function drawFace(canvas: HTMLCanvasElement, parts: Parts, face: FaceState) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = canvas.width / VIEW.w
  ctx.setTransform(scale, 0, 0, scale, -VIEW.x * scale, -VIEW.y * scale)
  ctx.clearRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h)
  ctx.imageSmoothingQuality = 'high'
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = INK

  if (face.mix < 1) ctx.drawImage(parts[face.from], 0, 0, CELL, CELL)
  ctx.globalAlpha = face.mix
  ctx.drawImage(parts[face.pose], 0, 0, CELL, CELL)
  ctx.globalAlpha = 1

  // 目と口は 1 回だけ描く。切り替えの途中で二重に透けないよう、前の位置から次の位置へつなぐ
  const [a, b] = [POSES[face.from], POSES[face.pose]]
  const mid = (from: readonly number[], to: readonly number[]) =>
    from.map((v, i) => lerp(v, to[i], face.mix))
  const pose = face.mix < 0.5 ? face.from : face.pose
  const skin = `rgb(${mid(a.skin, b.skin).map(Math.round).join(', ')})`
  for (const i of [0, 1] as const) {
    const [x, y] = mid(a.eyes[i], b.eyes[i])
    if (pose === 'joy') place(ctx, parts.happy, PLACES.happy, x, y)
    else drawEye(ctx, parts, face, skin, x, y)
  }
  const [noseX, noseY] = mid(a.nose, b.nose)
  if (pose === 'joy' && face.lips.h < 1) place(ctx, parts.smile, PLACES.smile, noseX, noseY)
  else drawLips(ctx, face.lips, noseX, noseY + MOUTH_TOP, pose === 'think' ? 0.75 : 1)
  place(ctx, parts.nose, PLACES.nose, noseX, noseY)
}

function place(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  { dx, dy, w, h }: { dx: number; dy: number; w: number; h: number },
  x: number,
  y: number
) {
  ctx.drawImage(image, x + dx, y + dy, w, h)
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  parts: Parts,
  { eye, lid }: FaceState,
  skin: string,
  x: number,
  top: number
) {
  const y = top + 27
  if (lid >= 0.9) {
    // 閉じた目
    ctx.beginPath()
    ctx.moveTo(x - 25, y + 9)
    ctx.quadraticCurveTo(x, y + 25, x + 25, y + 9)
    ctx.lineWidth = 4.8
    ctx.stroke()
    return
  }
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(x, y, 27, 26, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.clip()
  place(ctx, parts.pupil, PLACES.pupil, x + eye.x * 8, top + eye.y * 4.5)
  ctx.restore()
  place(ctx, parts.ring, PLACES.ring, x, top)
  if (lid <= 0.02) return

  // 下りてくる途中のまぶた。ふちより上を顔の色で塗り、ふちに線を引く
  const edge = lerp(y - 27, y + 12, lid) + 2
  const half = 28 * Math.sqrt(Math.max(0.05, 1 - ((edge - 2 - y) / 30) ** 2))
  const bend = edge - 2 + lerp(-16, 8, lid)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x - 34, y - 31)
  ctx.lineTo(x + 34, y - 31)
  ctx.lineTo(x + 34, edge)
  ctx.lineTo(x + half, edge)
  ctx.quadraticCurveTo(x, bend, x - half, edge)
  ctx.lineTo(x - 34, edge)
  ctx.closePath()
  ctx.clip()
  ctx.beginPath()
  ctx.ellipse(x, y, 32.5, 31.5, 0, 0, Math.PI * 2)
  ctx.fillStyle = skin
  ctx.fill()
  ctx.restore()
  ctx.beginPath()
  ctx.moveTo(x - half, edge)
  ctx.quadraticCurveTo(x, bend, x + half, edge)
  ctx.lineWidth = 4.6
  ctx.stroke()
}

function drawLips(
  ctx: CanvasRenderingContext2D,
  { w, h, s, c }: Lips,
  x: number,
  y: number,
  size: number
) {
  const half = w * size
  const low = c + (4 / 3) * (s + h * size)
  // 鼻の下の線
  ctx.beginPath()
  ctx.moveTo(x, y - 2)
  ctx.lineTo(x, y + Math.max(0, c + s - (h > 6 && s < -3 ? 5 : 0)))
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x - half, y + c)
  ctx.quadraticCurveTo(x, y + c + 2 * s, x + half, y + c)
  if (h > 0.6) {
    ctx.bezierCurveTo(x + half, y + low, x - half, y + low, x - half, y + c)
    ctx.closePath()
    ctx.fillStyle = MOUTH_COLOR
    ctx.fill()
  }
  ctx.lineWidth = 4.4
  ctx.stroke()
}
