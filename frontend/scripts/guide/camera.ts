/**
 * カメラワーク（フェーズ 6）: 録画のあとに、映像を切り抜いて拡大する（FFmpeg の zoompan）。
 * 位置と倍率の計算はここだけで行い、FFmpeg の式と、検査に使う計算を同じ値から作る
 */
import {
  GUIDE_CAMERA_FILL,
  GUIDE_CAMERA_MAX_ZOOM,
  GUIDE_CAMERA_MOVE_SECONDS,
  GUIDE_VIDEO_SIZE
} from '../../src/guide/config'
import { captionBottom } from './caption'

/** 動画の座標（1280×800）での矩形 */
export interface CameraRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * 録画で記録したカメラの動き 1 つ。startMs は動画の先頭（切り出し後）を 0 としたミリ秒で、
 * ここから GUIDE_CAMERA_MOVE_SECONDS かけて動く。target がなく zoom が 1 なら全体に戻る（'reset'）
 */
export interface TimelineCamera {
  startMs: number
  /** 寄る対象（動画の座標）。'reset' では省く */
  target?: CameraRect
  /** 動き終わったときの倍率（1〜GUIDE_CAMERA_MAX_ZOOM）。'reset' では 1 */
  zoom: number
  /**
   * 盤の上端（動画の座標）。あれば、対象を「盤のすぐ上に重ねる字幕の下端」から画面の下端までの中央に映す。
   * 対象でない所の盤は、字幕の下に入ってよい（盤全体を字幕の下に残すと、盤の下半分に寄れない。#196）
   */
  boardTop?: number
}

/** ある時刻のカメラ。crop は元の映像（1280×800）のうち、画面に映す範囲 */
export interface CameraState {
  zoom: number
  crop: CameraRect
}

/** zoompan の前に映像を広げる倍率。位置の丸めによる動きのかくつきを小さくする */
export const CAMERA_UPSCALE = 4
/** zoompan が出力するフレームレート（録画と同じ。50 にすると動きはよりなめらかだが、容量が約 3 割増える） */
export const CAMERA_FPS = 25

/** カメラの動きの決まり。カメラのある動画では、これが変わると作り直す（video-manifest のハッシュに入る） */
export const CAMERA_DESIGN = {
  /**
   * 位置と倍率の計算方法の版。計算を変えたら上げる（2: 盤の下端をテロップより上に保つ下限を足した。
   * 3: 倍率を省いたとき、対象の上端が盤の下端の下限で切れない倍率に抑える。
   * 4: 字幕を盤の上に移したので、盤の下端の下限をやめ、盤の上端の上限にした。倍率は対象の下端が切れない値に抑える。
   * 5: 盤の上端の上限をやめ、対象を字幕の下の場所の中央に映す。
   * 6: 映す範囲を出発点から到着点まで直接つなぐ。倍率と中心を別々に動かして画面の端で切り詰めると、途中で急に動き出すため）
   */
  version: 6,
  moveSeconds: GUIDE_CAMERA_MOVE_SECONDS,
  maxZoom: GUIDE_CAMERA_MAX_ZOOM,
  fill: GUIDE_CAMERA_FILL,
  upscale: CAMERA_UPSCALE,
  fps: CAMERA_FPS,
  size: GUIDE_VIDEO_SIZE
}

const W = GUIDE_VIDEO_SIZE.width
const H = GUIDE_VIDEO_SIZE.height
const clip = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
const EPS = 0.01

/** zoom を省いたとき: 対象が画面の GUIDE_CAMERA_FILL に収まる倍率を、1〜GUIDE_CAMERA_MAX_ZOOM に収める */
export function defaultZoom(target: CameraRect): number {
  const fit = Math.min(
    (W * GUIDE_CAMERA_FILL) / target.width,
    (H * GUIDE_CAMERA_FILL) / target.height
  )
  return clip(fit, 1, GUIDE_CAMERA_MAX_ZOOM)
}

/** 開始の順に並べたカメラ */
const sortCameras = (cameras: TimelineCamera[]) =>
  [...cameras].sort((a, b) => a.startMs - b.startMs)

/** 対象の中心を映す高さ。盤の上端が記録されていれば字幕の下の場所の中央、なければ画面の中央 */
function anchorY(cameras: TimelineCamera[]): number {
  const top = cameras.find((camera) => camera.boardTop !== undefined)?.boardTop
  return top === undefined ? H / 2 : (captionBottom(top) + H) / 2
}

/** 映す範囲。左上の位置と、元の映像に対する大きさの割合（1 / 倍率） */
interface View {
  x: number
  y: number
  size: number
}

/** カメラが動き終わったときに映す範囲。画面の外に出ないように収める */
function viewOf({ target, zoom }: TimelineCamera, anchor: number): View {
  const size = 1 / zoom
  if (!target) return { x: 0, y: 0, size }
  return {
    x: clip(target.x + target.width / 2 - (W / 2) * size, 0, W * (1 - size)),
    y: clip(target.y + target.height / 2 - anchor * size, 0, H * (1 - size)),
    size
  }
}

/**
 * 各カメラの動き。範囲の位置と大きさを同じ割合で動かすので、出発点と到着点が画面の中なら途中も画面の中に収まり、
 * 切り詰めが要らない。ratio は倍率の比（同じ速さで拡大して見えるよう、倍率は比で動かす）
 */
function cameraMoves(cameras: TimelineCamera[]) {
  const anchor = anchorY(cameras)
  let from: View = { x: 0, y: 0, size: 1 }
  return sortCameras(cameras).map((camera) => {
    const to = viewOf(camera, anchor)
    const move = {
      startSeconds: camera.startMs / 1000,
      ratio: from.size / to.size,
      x: to.x - from.x,
      y: to.y - from.y,
      size: to.size - from.size
    }
    from = to
    return move
  })
}

type Move = ReturnType<typeof cameraMoves>[number]

/** 動きのうち、倍率が変わらないもの（横や縦に動くだけ） */
const isPan = (move: Move) => Math.abs(move.ratio - 1) < 1e-6

/** 時刻（秒）のカメラの状態 */
export function cameraStateAt(cameras: TimelineCamera[], seconds: number): CameraState {
  const view: View = { x: 0, y: 0, size: 1 }
  for (const move of cameraMoves(cameras)) {
    const progress = clip((seconds - move.startSeconds) / GUIDE_CAMERA_MOVE_SECONDS, 0, 1)
    const eased = (1 - Math.cos(Math.PI * progress)) / 2
    const part = isPan(move) ? eased : (move.ratio ** -eased - 1) / (1 / move.ratio - 1)
    view.x += part * move.x
    view.y += part * move.y
    view.size += part * move.size
  }
  return {
    zoom: 1 / view.size,
    crop: { x: view.x, y: view.y, width: W * view.size, height: H * view.size }
  }
}

const num = (value: number) => value.toFixed(6)

/** 1 つの値（x・y・大きさ）を、初期値に各カメラの動きを足していく FFmpeg の式にする。cameraStateAt と同じ計算 */
function movingSum(initial: number, moves: Move[], pick: (move: Move) => number): string {
  const terms = moves
    .filter((move) => pick(move) !== 0)
    .map((move) => {
      const eased = `(1-cos(PI*clip((it-${num(move.startSeconds)})/${num(GUIDE_CAMERA_MOVE_SECONDS)},0,1)))/2`
      const part = isPan(move)
        ? eased
        : `(pow(${num(move.ratio)},-(${eased}))-1)/(${num(1 / move.ratio - 1)})`
      return `(${num(pick(move))})*(${part})`
    })
  return [num(initial), ...terms].join('+')
}

/**
 * 録画（1280×800）に付ける FFmpeg のフィルター（scale で広げてから zoompan）。
 * 出力は 1280×800、CAMERA_FPS。cameras が空なら呼ばない。
 * yuv444p にするのは、色を間引いた形式だと zoompan が位置を 2px 単位に丸め、動きがかくつくため
 */
export function buildCameraFilter(cameras: TimelineCamera[]): string {
  const moves = cameraMoves(cameras)
  const position = (pick: (move: Move) => number) =>
    `${CAMERA_UPSCALE}*(${movingSum(0, moves, pick)})`
  return (
    `fps=${CAMERA_FPS},scale=iw*${CAMERA_UPSCALE}:ih*${CAMERA_UPSCALE}:flags=bicubic,format=yuv444p,` +
    `zoompan=z='1/(${movingSum(1, moves, (m) => m.size)})'` +
    `:x='${position((m) => m.x)}':y='${position((m) => m.y)}'` +
    `:d=1:s=${W}x${H}:fps=${CAMERA_FPS}`
  )
}

/** 映像に焼き込むテロップの本体（動画の座標）と、表示する区間 */
export interface CameraTelop {
  rect: CameraRect
  startSeconds: number
  endSeconds: number
}

const overlaps = (a: CameraRect, b: CameraRect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/**
 * カメラの動きを検査し、問題を日本語の文の配列で返す（なければ空）。
 * 動画の長さ・テロップを受け取り、寄っている対象が画面の外に出ないか、盤の上に重ねる字幕（captionBottom。盤の上端から計算）にかからないか、テロップと重ならないか、
 * 動きどうしが重ならないか、最後が全体で終わるかを調べる
 */
export function checkCameraFraming(
  cameras: TimelineCamera[],
  options: { durationSeconds: number; telops: CameraTelop[]; captionBottom?: number }
): string[] {
  const { durationSeconds, telops, captionBottom } = options
  const sorted = sortCameras(cameras)
  const problems: string[] = []
  const sec = (value: number) => `${value.toFixed(2)} 秒`
  const move = GUIDE_CAMERA_MOVE_SECONDS

  for (const [i, camera] of sorted.entries()) {
    const start = camera.startMs / 1000
    const next = sorted[i + 1]
    if (next && (next.startMs - camera.startMs) / 1000 < move - 1e-9) {
      problems.push(
        `${sec(next.startMs / 1000)}: カメラの動きが前の動き（${sec(start)} 開始）と重なります（開始の間隔は ${move} 秒以上にしてください）`
      )
    }
    if (start + move > durationSeconds + 1e-9) {
      problems.push(
        `${sec(start)}: カメラの動き終わり（${sec(start + move)}）が動画の長さ（${sec(durationSeconds)}）を超えます`
      )
    }
    if (camera.zoom < 1 || camera.zoom > GUIDE_CAMERA_MAX_ZOOM) {
      problems.push(
        `${sec(start)}: カメラの倍率（${camera.zoom}）が 1〜${GUIDE_CAMERA_MAX_ZOOM} の範囲外です`
      )
    }
    if (!camera.target && camera.zoom !== 1) {
      problems.push(
        `${sec(start)}: 対象がないのにカメラの倍率が 1 ではありません（${camera.zoom}）。対象がなければ 1（'reset'）にしてください`
      )
    }
  }

  const reported = new Set<string>()
  const report = (key: string, message: string) => {
    if (reported.has(key)) return
    reported.add(key)
    problems.push(message)
  }
  const step = 1 / CAMERA_FPS
  const times = [] as number[]
  for (let k = 0; k * step < durationSeconds; k++) times.push(k * step)
  times.push(durationSeconds)
  for (const t of times) {
    let index = -1
    for (const [i, camera] of sorted.entries()) if (camera.startMs / 1000 <= t + 1e-9) index = i
    const target = index >= 0 ? sorted[index].target : undefined
    if (!target) continue
    // 動いているあいだは、対象がまだ画面に入りきっていなくてよい。止まってからを調べる
    if (t < sorted[index].startMs / 1000 + move - 1e-9) continue
    const { crop } = cameraStateAt(sorted, t)
    const scale = W / crop.width
    const shown: CameraRect = {
      x: (target.x - crop.x) * scale,
      y: (target.y - crop.y) * scale,
      width: target.width * scale,
      height: target.height * scale
    }
    const label = `カメラ ${index + 1}（${sec(sorted[index].startMs / 1000)} 開始）の対象`
    if (
      shown.x < -EPS ||
      shown.y < -EPS ||
      shown.x + shown.width > W + EPS ||
      shown.y + shown.height > H + EPS
    ) {
      report(`${index}:out`, `${sec(t)}: ${label}が画面からはみ出します`)
    } else if (captionBottom !== undefined && shown.y < captionBottom - EPS) {
      report(
        `${index}:subtitle`,
        `${sec(t)}: ${label}が字幕の下端（${captionBottom}px）より上にかかります`
      )
    }
    for (const [n, telop] of telops.entries()) {
      if (t >= telop.startSeconds && t < telop.endSeconds && overlaps(shown, telop.rect)) {
        report(`${index}:telop${n}`, `${sec(t)}: ${label}が、表示中のテロップと重なります`)
      }
    }
  }

  const last = cameraStateAt(sorted, durationSeconds)
  if (Math.abs(last.zoom - 1) > 1e-6) {
    problems.push(
      `${sec(durationSeconds)}: 動画の最後でカメラが全体に戻っていません（倍率 ${last.zoom.toFixed(2)}）。最後は 'reset' で全体に戻してください`
    )
  }
  return problems
}
