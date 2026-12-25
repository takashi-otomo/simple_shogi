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
   * 盤の上端（動画の座標）。あれば、寄っても拡大した盤の上端が元の位置より上に出ないよう、
   * 切り抜きの上端を「盤の上端 ×（1 − 1/倍率）」以下にする。盤のすぐ上に重ねる字幕に盤がかからないため（#99）
   */
  boardTop?: number
}

/** ある時刻のカメラ。crop は元の映像（1280×800）のうち、画面に映す範囲 */
export interface CameraState {
  zoom: number
  centerX: number
  centerY: number
  crop: CameraRect
}

/** zoompan の前に映像を広げる倍率。位置の丸めによる動きのかくつきを小さくする */
export const CAMERA_UPSCALE = 4
/** zoompan が出力するフレームレート（録画と同じ） */
export const CAMERA_FPS = 25

/** カメラの動きの決まり。カメラのある動画では、これが変わると作り直す（video-manifest のハッシュに入る） */
export const CAMERA_DESIGN = {
  /**
   * 位置と倍率の計算方法の版。計算を変えたら上げる（2: 盤の下端をテロップより上に保つ下限を足した。
   * 3: 倍率を省いたとき、対象の上端が盤の下端の下限で切れない倍率に抑える。
   * 4: 字幕を盤の上に移したので、盤の下端の下限をやめ、盤の上端の上限にした。倍率は対象の下端が切れない値に抑える）
   */
  version: 4,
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

/** 盤の上端の上限で寄るとき、対象の下端の下に残す余白（画面の高さに対する割合） */
const BOTTOM_MARGIN = 0.05

/**
 * zoom を省いたとき: 対象が画面の GUIDE_CAMERA_FILL に収まる倍率を、1〜GUIDE_CAMERA_MAX_ZOOM に収める。
 * 盤の上端（boardTop）があれば、切り抜きの上端の上限「盤の上端 ×（1 − 1/倍率）」でも
 * 対象の下端（と余白）が映る倍率「（画面の高さ − 盤の上端）÷（対象の下端 − 盤の上端）」以下にする（#99）
 */
export function defaultZoom(target: CameraRect, boardTop?: number): number {
  const fit = Math.min(
    (W * GUIDE_CAMERA_FILL) / target.width,
    (H * GUIDE_CAMERA_FILL) / target.height
  )
  const bottom = Math.min(target.y + target.height + H * BOTTOM_MARGIN, H)
  const ceilingLimit =
    boardTop !== undefined && bottom > boardTop ? (H - boardTop) / (bottom - boardTop) : Infinity
  return clip(Math.min(fit, ceilingLimit), 1, GUIDE_CAMERA_MAX_ZOOM)
}

/** 開始の順に並べたカメラ */
const sortCameras = (cameras: TimelineCamera[]) =>
  [...cameras].sort((a, b) => a.startMs - b.startMs)

/** カメラが動き終わったときの中心 */
const centerOf = (camera: TimelineCamera) => ({
  x: camera.target ? camera.target.x + camera.target.width / 2 : W / 2,
  y: camera.target ? camera.target.y + camera.target.height / 2 : H / 2
})

/** 各カメラについて、直前の状態（最初は倍率 1・画面の中心）との差 */
function cameraDeltas(sorted: TimelineCamera[]) {
  let zoom = 1
  let x = W / 2
  let y = H / 2
  return sorted.map((camera) => {
    const center = centerOf(camera)
    const delta = {
      startSeconds: camera.startMs / 1000,
      zoom: camera.zoom - zoom,
      x: center.x - x,
      y: center.y - y
    }
    zoom = camera.zoom
    x = center.x
    y = center.y
    return delta
  })
}

/** 時刻（秒）のカメラの状態 */
export function cameraStateAt(cameras: TimelineCamera[], seconds: number): CameraState {
  let zoom = 1
  let centerX = W / 2
  let centerY = H / 2
  for (const delta of cameraDeltas(sortCameras(cameras))) {
    const progress = clip((seconds - delta.startSeconds) / GUIDE_CAMERA_MOVE_SECONDS, 0, 1)
    const eased = (1 - Math.cos(Math.PI * progress)) / 2
    zoom += eased * delta.zoom
    centerX += eased * delta.x
    centerY += eased * delta.y
  }
  const width = W / zoom
  const height = H / zoom
  return {
    zoom,
    centerX,
    centerY,
    crop: {
      x: clip(centerX - width / 2, 0, W - width),
      y: clip(Math.min(centerY - height / 2, ceilingY(cameras, zoom)), 0, H - height),
      width,
      height
    }
  }
}

/** 盤の上端（カメラのどれかに記録されていれば、その値） */
const boardTopOf = (cameras: TimelineCamera[]) =>
  cameras.find((camera) => camera.boardTop !== undefined)?.boardTop

/** 切り抜きの上端の上限（盤の上端がなければ上限なし） */
function ceilingY(cameras: TimelineCamera[], zoom: number): number {
  const top = boardTopOf(cameras)
  return top === undefined ? Infinity : top * (1 - 1 / zoom)
}

const num = (value: number) => value.toFixed(3)

/** 1 つの値（倍率・中心 x・中心 y）を、初期値に各カメラの差を余弦で足していく FFmpeg の式にする */
function easedSum(
  initial: number,
  deltas: ReturnType<typeof cameraDeltas>,
  pick: (delta: ReturnType<typeof cameraDeltas>[number]) => number
): string {
  const terms = deltas
    .filter((delta) => pick(delta) !== 0)
    .map((delta) => {
      const eased = `(1-cos(PI*clip((it-${num(delta.startSeconds)})/${num(GUIDE_CAMERA_MOVE_SECONDS)},0,1)))/2`
      const amount = pick(delta)
      return `${amount < 0 ? `(${num(amount)})` : num(amount)}*(${eased})`
    })
  return [num(initial), ...terms].join('+')
}

/**
 * 録画（1280×800）に付ける FFmpeg のフィルター（scale で広げてから zoompan）。
 * 出力は 1280×800、CAMERA_FPS。cameras が空なら呼ばない
 */
export function buildCameraFilter(cameras: TimelineCamera[]): string {
  const deltas = cameraDeltas(sortCameras(cameras))
  const zoom = `(${easedSum(1, deltas, (d) => d.zoom)})`
  const centerX = `(${easedSum(W / 2, deltas, (d) => d.x)})`
  const centerY = `(${easedSum(H / 2, deltas, (d) => d.y)})`
  const top = boardTopOf(cameras)
  const position = (center: string, size: 'iw' | 'ih') => {
    const start = `${center}*${CAMERA_UPSCALE}-${size}/${zoom}/2`
    // 縦は、盤の上端が元の位置より上に出ないよう上限を付ける（cameraStateAt と同じ計算）
    const bounded =
      size === 'ih' && top !== undefined
        ? `min(${start},${num(top * CAMERA_UPSCALE)}*(1-1/${zoom}))`
        : start
    return `clip(${bounded},0,${size}-${size}/${zoom})`
  }
  return (
    `fps=${CAMERA_FPS},scale=iw*${CAMERA_UPSCALE}:ih*${CAMERA_UPSCALE}:flags=bicubic,` +
    `zoompan=z='${zoom}':x='${position(centerX, 'iw')}':y='${position(centerY, 'ih')}'` +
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
