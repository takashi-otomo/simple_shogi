import { drawFace, LIPS, type FaceState } from './face'
import { AT_REST, createMesh, VIEW, type BodyMotion, type DrawMesh } from './mesh'
import { clamp, lag, makeNoise, randomInterval, Spring } from './motion'
import { loadParts, type Parts } from './parts'
import type { ItohaPose } from './talks'
import { visemes, type Viseme } from './visemes'

/** 画面に見えている間だけ動かす */
const active = new Set<ItohaRig>()
let frame = 0
let last = 0
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  for (const rig of active) rig.tick(dt)
  frame = active.size > 0 ? requestAnimationFrame(loop) : 0
}
function start(rig: ItohaRig) {
  active.add(rig)
  if (frame) return
  last = performance.now()
  frame = requestAnimationFrame(loop)
}

/** まばたき 1 回の長さ（秒）と、その中のまぶたの閉じ具合。閉じるのは速く、開くのはゆっくり */
const BLINK_SECONDS = 0.24
const lidAt = (t: number) => (t < 0 ? 0 : t < 0.07 ? t / 0.07 : t < 0.1 ? 1 : 1 - (t - 0.1) / 0.14)

/**
 * イトハを動かす仕組み。1 枚の絵を曲げ、目と口だけを差し替える。
 * 方式と決めた経緯は docs/guide-character-motion/README.md
 */
export class ItohaRig {
  private parts: Parts | null = null
  private mesh: DrawMesh | null = null
  private readonly picture = document.createElement('canvas')
  private readonly observer: IntersectionObserver | null = null
  private destroyed = false

  private time = Math.random() * 9
  private readonly noise = [makeNoise(), makeNoise(), makeNoise()]
  private face: FaceState = {
    from: 'talk',
    pose: 'talk',
    mix: 1,
    eye: { x: 0, y: 0 },
    lid: 0,
    lips: { ...LIPS.rest }
  }
  private body: BodyMotion = AT_REST

  private pending: ItohaPose | null = null
  private crouch = 0
  private target: Element | null = null
  private gaze = { x: 0, y: 0 }
  private turn = { x: 0, y: 0 }
  private glance = { x: 0, y: 0, left: 0 }
  private roll = 0
  private blink = -1
  private untilBlink = 0.8 + randomInterval(2.5)
  private queue: Viseme[] = []
  private sound: Viseme | null = null
  private soundLeft = 0

  private readonly squash = new Spring(260, 15)
  private readonly earSprings = [new Spring(90, 7), new Spring(70, 6)]
  private readonly hair = new Spring(60, 5.5)
  private readonly brow = new Spring(200, 14)
  private readonly hand = new Spring(150, 11)

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly animates: boolean
  ) {
    if (typeof IntersectionObserver === 'undefined') return
    this.observer = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) active.delete(this)
      else if (this.parts) this.wake()
      else void this.load()
    })
    this.observer.observe(canvas)
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  destroy() {
    this.destroyed = true
    active.delete(this)
    this.observer?.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
  }

  /** 姿を変える。一度沈んでから変わり、少し行き過ぎて戻る */
  act(pose: ItohaPose) {
    if (!this.animates) {
      this.face.from = this.face.pose = pose
      this.draw()
    } else if (pose !== (this.pending ?? this.face.pose)) {
      this.pending = pose
      this.crouch = 0.13
    }
  }

  /** 見る先。null なら正面 */
  look(target: Element | null) {
    this.target = target
  }

  /** 読みがなに合わせて口を動かす */
  speak(yomi: string) {
    this.hush()
    if (this.animates) this.queue = visemes(yomi)
  }

  hush() {
    this.queue = []
    this.sound = null
    this.soundLeft = 0
  }

  private readonly onLost = (event: Event) => {
    // 止めないと、戻ったときの知らせが来ない
    event.preventDefault()
    this.mesh = null
  }

  private readonly onRestored = () => {
    this.mesh = createMesh(this.canvas)
    this.draw()
  }

  private async load() {
    try {
      const parts = await loadParts()
      if (this.destroyed || this.parts) return
      this.parts = parts
      this.mesh = createMesh(this.canvas)
      this.wake()
    } catch {
      // 絵が読めなくても、せりふは読めるのでそのままにする
    }
  }

  private wake() {
    this.resize()
    if (this.animates) start(this)
  }

  private resize() {
    const width = Math.round(this.canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))
    const height = Math.round((width * VIEW.h) / VIEW.w)
    if (width > 0 && this.canvas.width !== width)
      for (const canvas of [this.canvas, this.picture]) {
        canvas.width = width
        canvas.height = height
      }
    this.draw()
  }

  tick(dt: number) {
    this.time += dt
    const turnSpeed = this.stepGaze(dt)
    this.stepBlink(dt)
    const speaking = this.stepLips(dt)
    this.stepPose(dt)
    this.stepBody(dt, turnSpeed, speaking)
    this.draw()
  }

  /** 目が先に動き、頭は遅れて追う。頭の回る速さを返す */
  private stepGaze(dt: number): number {
    const goal = this.gazeGoal(dt)
    // 大きく見る先を変えるときは、まばたきをはさむ
    if (Math.hypot(goal.x - this.gaze.x, goal.y - this.gaze.y) > 0.7 && this.blink < 0)
      this.blink = 0
    this.gaze = goal
    const { eye } = this.face
    const before = this.turn.x
    for (const axis of ['x', 'y'] as const) {
      eye[axis] = lag(eye[axis], goal[axis], dt, 0.045)
      this.turn[axis] = lag(this.turn[axis], goal[axis] * 0.8, dt, 0.32)
    }
    return dt > 0 ? (this.turn.x - before) / dt : 0
  }

  private gazeGoal(dt: number): { x: number; y: number } {
    if (this.target) {
      const from = this.canvas.getBoundingClientRect()
      const to = this.target.getBoundingClientRect()
      const dx = to.left + to.width / 2 - (from.left + from.width / 2)
      const dy = to.top + to.height / 2 - (from.top + from.height * 0.48)
      const angle = Math.atan2(dy, dx)
      const reach = Math.min(1, Math.hypot(dx, dy) / (from.width * 0.9))
      return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach }
    }
    if (this.face.pose === 'think') return { x: 0.75, y: -0.8 }
    // 何もないときも、ときどき目を小さく動かす
    this.glance.left -= dt
    if (this.glance.left <= 0) {
      const ahead = Math.random() < 0.6
      this.glance = {
        x: ahead ? 0 : (Math.random() - 0.5) * 0.7,
        y: ahead ? 0 : (Math.random() - 0.5) * 0.3,
        left: 0.7 + randomInterval(1.8)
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
        this.untilBlink = Math.random() < 0.15 ? 0.12 : 0.7 + randomInterval(3.2)
      }
    } else {
      this.untilBlink -= dt
      if (this.untilBlink <= 0) this.blink = 0
    }
    this.face.lid = lidAt(this.blink)
  }

  /** 口は速く開いて、ゆっくり閉じる。話している途中かを返す */
  private stepLips(dt: number): boolean {
    this.soundLeft -= dt
    while (this.soundLeft <= 0 && this.queue.length > 0) {
      this.sound = this.queue.shift()!
      this.soundLeft += this.sound.seconds
    }
    if (this.soundLeft <= 0) {
      this.sound = null
      this.soundLeft = 0
    }
    const { lips, pose } = this.face
    const goal = LIPS[this.sound?.shape ?? (pose === 'think' ? 'flat' : 'rest')]
    // ま・ば・ぱ行は、唇をすばやく閉じきる
    const tau = goal.h > lips.h ? 0.028 : this.sound?.lipsShut ? 0.014 : 0.06
    for (const key of ['w', 'h', 's', 'c'] as const) lips[key] = lag(lips[key], goal[key], dt, tau)
    return this.sound !== null
  }

  private stepPose(dt: number) {
    if (this.pending) {
      this.crouch -= dt
      if (this.crouch <= 0) {
        this.face.from = this.face.pose
        this.face.pose = this.pending
        this.face.mix = 0
        this.pending = null
        // 伸び上がり、手とまゆが少し遅れて付いてくる
        this.squash.v += 1.15
        this.hand.x = -0.34
        this.hand.v = 0
        this.brow.v += 60
      }
    }
    this.face.mix = Math.min(1, this.face.mix + dt / 0.09)
  }

  private stepBody(dt: number, turnSpeed: number, speaking: boolean) {
    const { time, noise } = this
    const { pose } = this.face
    const sway = noise[0](time * 0.33)
    const talk = speaking ? noise[2](time * 1.9) : 0
    const tilt =
      noise[1](time * 0.27) * 0.035 +
      talk * 0.022 +
      this.turn.x * 0.03 +
      (pose === 'think' ? 0.045 : 0)
    this.roll = lag(this.roll, tilt, dt, 0.16)
    const squash = this.squash.step(this.pending ? -0.045 : 0, dt)
    // 耳と毛先は、頭の動きに遅れて付いてくる（左右で少しずらす）
    const pull = clamp(-turnSpeed * 0.05 - this.squash.v * 0.09, -0.35, 0.35)
    const earSway = (phase: number) => Math.sin(time * 1.57 - phase) * 0.022
    const wave = pose === 'cheer' ? Math.sin(time * 5) * 0.035 : Math.sin(time * 1.57 - 0.6) * 0.02
    this.body = {
      yaw: [this.turn.x, this.turn.y],
      roll: this.roll,
      // 息は 4 秒で 1 回
      breath: Math.sin((time * Math.PI) / 2),
      squash: 1 + squash,
      brow: this.brow.step(Math.max(0, talk) * 2.5 + (pose === 'cheer' ? 2 : 0), dt),
      lean: sway * 3.2,
      ears: [
        this.earSprings[0].step(pull + earSway(0.9), dt),
        this.earSprings[1].step(-pull * 0.6 - turnSpeed * 0.03 - earSway(1.35), dt)
      ],
      hair: this.hair.step(-turnSpeed * 2.2 - sway * 1.4, dt),
      wave: this.hand.step(wave + talk * 0.05, dt)
    }
  }

  private draw() {
    if (!this.parts || this.picture.width === 0) return
    drawFace(this.picture, this.parts, this.face)
    if (this.mesh) {
      this.mesh(this.picture, this.face.pose, this.body)
      return
    }
    // WebGL が使えない端末では、曲げずにそのまま出す（目と口は動く）
    const flat = this.canvas.getContext('2d')
    flat?.clearRect(0, 0, this.canvas.width, this.canvas.height)
    flat?.drawImage(this.picture, 0, 0)
  }
}
