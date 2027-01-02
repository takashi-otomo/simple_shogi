import { start, stop } from '../helper/loop'
import { lag, makeNoise, randomInterval, Spring } from '../helper/motion'
import type { HelperPose, HelperRig } from '../helper/types'
import { drawFace, FACE_PIXELS } from './face'
import { SHAPES, type LipWeights } from './lips'
import { createMouthPainter, type MouthPainter } from './mouth'
import { mouthSteps, type MouthStep } from './mouthSteps'
import { loadParts, SIZE, VIEW, type HandName, type KyokoParts } from './parts'
import { AT_REST, createPortrait, type Portrait, type PortraitMotion } from './portrait'

/** まばたき 1 回の長さ（秒）と、その中のまぶたの閉じ具合。閉じるのは速く、開くのはゆっくり */
const BLINK_SECONDS = 0.28
const lidAt = (t: number) =>
  t < 0 ? 0 : t < 0.08 ? t / 0.08 : t < 0.115 ? 1 : 1 - (t - 0.115) / 0.165

/** 姿ごとの、ほほえみの強さ */
const SMILES: Record<HelperPose, number> = {
  talk: 0,
  point: 0.25,
  show: 0.25,
  think: 0,
  cheer: 0.8,
  joy: 0.8
}
/** 姿ごとの手。話すだけの姿では出さない */
const GESTURES: Partial<Record<HelperPose, HandName>> = {
  show: 'show',
  point: 'point',
  cheer: 'hello',
  joy: 'clasp'
}
/** 笑顔をやめるまで待つ時間（秒）。姿が続けて変わっても、笑顔がちらつかないようにする */
const SMILE_HOLD = 0.7
/** よろこんで手を合わせている時間（秒）。過ぎたら下ろす */
const CLASP_SECONDS = 2.6
/** よろこんで跳ねる、1 回ずつの長さ（秒）と高さ（画素） */
const HOPS = [
  { seconds: 0.36, height: 24 },
  { seconds: 0.26, height: 10 }
]
/** カーソルを見続ける時間（秒） */
const POINTER_HOLD = 2.5

/** 跳ねた高さ。1 回ずつが放物線になる */
export function hopAt(t: number): number {
  let left = t
  for (const { seconds, height } of HOPS) {
    if (left >= 0 && left < seconds) {
      const u = left / seconds
      return 4 * height * u * (1 - u)
    }
    left -= seconds
  }
  return 0
}

/** 口を開くと、あごの先が下がる割合 */
const JAWS: LipWeights = { a: 1, o: 0.7, e: 0.6, i: 0.2, u: 0.15, n: 0 }

/**
 * 京子を動かす仕組み。1 枚の絵をわずかに曲げ、目と口を差し替え、手を下から重ねる。
 * リアルな顔はゆがみが目立つので、イトハより動きを小さくしている。
 * 方式と決めた経緯は docs/guide-character-motion/kyoko/README.md
 */
export class KyokoRig implements HelperRig {
  private parts: KyokoParts | null = null
  private portrait: Portrait | null = null
  private mouth: MouthPainter | null = null
  private readonly face = document.createElement('canvas')
  private readonly observer: IntersectionObserver | null = null
  private destroyed = false

  private time = Math.random() * 9
  private readonly noise = [makeNoise(), makeNoise(), makeNoise()]
  private motion: PortraitMotion = AT_REST
  private readonly weights: LipWeights = { n: 1, a: 0, i: 0, u: 0, e: 0, o: 0 }

  private pose: HelperPose = 'talk'
  private target: Element | null = null
  private gaze = { x: 0, y: 0 }
  private readonly eye = { x: 0, y: 0 }
  private readonly head = { x: 0, y: 0 }
  private glance = { x: 0, y: 0, left: 0 }
  private roll = 0
  private nod = 0
  private jaw = 0
  private smile = 0
  private smileGoal = 0
  private smileLeft = 0
  private hopTime = Infinity
  private hand: HandName | null = null
  private readonly raise = new Spring(130, 17)
  private readonly hair = new Spring(55, 5)
  private pointer = { x: 0, y: 0, until: 0 }
  private blink = -1
  private untilBlink = 0.8 + randomInterval(2.5)
  private lid = 0
  private queue: MouthStep[] = []
  private sound: MouthStep | null = null
  private soundLeft = 0
  private spokeAt = 0

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly animates: boolean
  ) {
    this.face.width = this.face.height = FACE_PIXELS
    if (typeof IntersectionObserver === 'undefined') return
    this.observer = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) stop(this)
      else if (this.parts) this.wake()
      else void this.load()
    })
    this.observer.observe(canvas)
    if (animates) window.addEventListener('pointermove', this.onPointer, { passive: true })
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  destroy() {
    this.destroyed = true
    stop(this)
    this.observer?.disconnect()
    window.removeEventListener('pointermove', this.onPointer)
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.portrait?.destroy()
    this.mouth?.destroy()
  }

  act(pose: HelperPose) {
    if (pose === 'joy' && this.pose !== 'joy') this.hopTime = 0
    this.pose = pose
    // 動かさないときは、手を決まった位置に出したままにする
    if (!this.animates) {
      this.hand = GESTURES[pose] ?? null
      this.motion = { ...AT_REST, hand: this.hand, raise: 1, smile: SMILES[pose] }
      this.draw()
    }
  }

  look(target: Element | null) {
    this.target = target
  }

  speak(yomi: string, rate = 1) {
    this.hush()
    if (!this.animates) return
    this.queue = mouthSteps(yomi).map((step) => ({ ...step, seconds: step.seconds * rate }))
    this.spokeAt = performance.now()
  }

  hush() {
    this.queue = []
    this.sound = null
    this.soundLeft = 0
  }

  private readonly onPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    this.pointer = {
      x: event.clientX,
      y: event.clientY,
      until: performance.now() + POINTER_HOLD * 1000
    }
  }

  private readonly onLost = (event: Event) => {
    // 止めないと、戻ったときの知らせが来ない
    event.preventDefault()
    this.portrait = null
  }

  private readonly onRestored = () => {
    if (this.parts) this.portrait = createPortrait(this.canvas, this.parts)
    this.draw()
  }

  private async load() {
    try {
      const parts = await loadParts()
      if (this.destroyed || this.parts) return
      this.parts = parts
      this.portrait = createPortrait(this.canvas, parts)
      this.mouth = createMouthPainter(parts)
      // 絵を待つ間に過ぎた分は、文字に合わせて飛ばす
      if (this.queue.length > 0) this.soundLeft = (this.spokeAt - performance.now()) / 1000
      this.wake()
    } catch {
      // 絵が読めなくても、せりふは読めるのでそのままにする
    }
  }

  private wake() {
    const size = Math.round(this.canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))
    if (size > 0 && (this.canvas.width !== size || this.canvas.height !== size))
      this.canvas.width = this.canvas.height = size
    this.draw()
    if (this.animates) start(this)
  }

  tick(dt: number) {
    this.time += dt
    this.stepGaze(dt)
    this.stepBlink(dt)
    this.stepLips(dt)
    this.stepBody(dt)
    this.draw()
  }

  /** 目が先に動き、頭は遅れて追う */
  private stepGaze(dt: number) {
    const goal = this.gazeGoal(dt)
    // 大きく見る先を変えるときは、まばたきをはさむ
    if (Math.hypot(goal.x - this.gaze.x, goal.y - this.gaze.y) > 0.8 && this.blink < 0)
      this.blink = 0
    this.gaze = goal
    for (const axis of ['x', 'y'] as const) {
      this.eye[axis] = lag(this.eye[axis], goal[axis], dt, 0.045)
      this.head[axis] = lag(this.head[axis], goal[axis] * 0.75, dt, 0.38)
    }
  }

  private gazeGoal(dt: number): { x: number; y: number } {
    // 説明している所を見る。なければ、動いているカーソルを追う
    const to = this.target?.getBoundingClientRect()
    const seen = to
      ? { x: to.left + to.width / 2, y: to.top + to.height / 2 }
      : performance.now() < this.pointer.until
        ? this.pointer
        : null
    if (seen) {
      const from = this.canvas.getBoundingClientRect()
      const dx = seen.x - (from.left + from.width / 2)
      const dy = seen.y - (from.top + from.height * 0.3)
      const angle = Math.atan2(dy, dx)
      const reach = Math.min(1, Math.hypot(dx, dy) / (from.width * 0.8))
      return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach }
    }
    // 何もないときも、ときどき目を小さく動かす
    this.glance.left -= dt
    if (this.glance.left <= 0) {
      const ahead = Math.random() < 0.65
      this.glance = {
        x: ahead ? 0 : (Math.random() - 0.5) * 0.7,
        y: ahead ? 0 : (Math.random() - 0.5) * 0.25,
        left: 1 + randomInterval(2.2)
      }
    }
    return { x: this.glance.x, y: this.glance.y }
  }

  private stepBlink(dt: number) {
    if (this.blink >= 0) {
      this.blink += dt
      if (this.blink > BLINK_SECONDS) {
        this.blink = -1
        // ときどき、続けて 2 回まばたきする
        this.untilBlink = Math.random() < 0.12 ? 0.14 : 1.1 + randomInterval(2.9)
      }
    } else {
      this.untilBlink -= dt
      if (this.untilBlink <= 0) this.blink = 0
    }
    this.lid = lidAt(this.blink)
  }

  /** 口の形ごとの重みを、いまの音へ近づける。子音では、閉じた口を混ぜて開きを小さくする */
  private stepLips(dt: number) {
    this.soundLeft -= dt
    while (this.soundLeft <= 0 && this.queue.length > 0) {
      this.sound = this.queue.shift()!
      this.soundLeft += this.sound.seconds
    }
    if (this.soundLeft <= 0) {
      this.sound = null
      this.soundLeft = 0
    }
    const { shape, open } = this.sound ?? { shape: 'n' as const, open: 1 }
    const tau = shape === 'n' ? (open < 0.15 ? 0.027 : 0.045) : open < 0.71 ? 0.039 : 0.051
    for (const key of SHAPES) {
      const goal = (key === shape ? open : 0) + (key === 'n' ? 1 - open : 0)
      this.weights[key] = lag(this.weights[key], goal, dt, tau)
    }
    this.jaw = lag(this.jaw, JAWS[shape] * open, dt, 0.05)
  }

  private stepBody(dt: number) {
    const { time, noise } = this
    const speaking = this.sound !== null
    // 笑顔は、すぐに出し、少し待ってからやめる
    const smile = SMILES[this.pose]
    this.smileLeft = smile >= this.smileGoal ? SMILE_HOLD : this.smileLeft - dt
    if (smile > this.smileGoal || this.smileLeft <= 0) this.smileGoal = smile
    this.smile = lag(this.smile, this.smileGoal, dt, 0.22)
    this.hopTime += dt
    this.stepHand(dt)
    const tilt =
      noise[1](time * 0.24) * 0.02 +
      (speaking ? noise[2](time * 1.5) * 0.016 : 0) +
      this.head.x * 0.02 +
      this.smile * 0.016
    this.roll = lag(this.roll, tilt, dt, 0.2)
    this.nod = lag(this.nod, speaking ? noise[0](time * 1.1 + 40) * 1.4 : 0, dt, 0.18)
    const lean = noise[0](time * 0.3) * 8
    // 毛先は、頭と体が動いた分を、ばねで遅れて追う
    const sway = lean + this.roll * 300 + this.head.x * 5
    const hair = this.hair.step(sway, dt) - sway
    const seen = 1 - this.lid
    this.motion = {
      yaw: [this.head.x, this.head.y + this.nod],
      gaze: [this.eye.x * 4.6 * seen, this.eye.y * 1.8 * seen],
      roll: this.roll,
      // 息は 4 秒で 1 回
      breath: Math.sin((time * Math.PI) / 2),
      lean,
      smile: this.smile,
      jaw: this.jaw,
      hair,
      hop: hopAt(this.hopTime),
      hand: this.hand,
      raise: this.raise.x,
      // 話している間は、せりふに合わせて手を小さく動かす
      wave: Math.sin(time * 1.57 - 0.6) * 0.012 + (speaking ? noise[2](time * 1.3 + 80) * 0.05 : 0)
    }
  }

  /** 手を替えるときは、いちど下ろしてから、次の手を上げる */
  private stepHand(dt: number) {
    const resting = this.pose === 'joy' && this.hopTime > CLASP_SECONDS
    const next = resting ? null : (GESTURES[this.pose] ?? null)
    if (this.hand === null) this.hand = next
    const up = this.hand !== null && this.hand === next
    this.raise.step(up ? 1 : -0.15, dt)
    if (!up && this.raise.x <= 0.02) this.hand = next
  }

  private draw() {
    if (!this.parts || this.canvas.width === 0) return
    if (this.portrait) {
      drawFace(this.face, this.parts, this.mouth, this.weights, this.lid)
      this.portrait.draw(this.face, this.motion)
      return
    }
    // WebGL が使えない端末では、止まった絵を出す
    const { base } = this.parts
    const k = base.width / SIZE
    const { width, height } = this.canvas
    this.canvas
      .getContext('2d')
      ?.drawImage(base, VIEW.x * k, VIEW.y * k, VIEW.size * k, VIEW.size * k, 0, 0, width, height)
  }
}
