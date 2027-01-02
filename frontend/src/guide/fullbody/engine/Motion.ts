import { clamp, lag, makeNoise, Spring } from '../../helper/motion'
import { centerOf, type Camera, type ViewName } from './Camera'
import { Blink, Lips, Smile } from './expression'
import { Gaze } from './Gaze'
import { RAD, smoothstep, transform } from './geometry'
import { CROUCH, GESTURES, LEAP, toGoal, type Gesture, type Step } from './gestures'
import type { Skeleton } from './Skeleton'
import { GRAVITY } from './sway/SwayModel'
import { CONTROLS, type Channels, type Control, type Figure, type Point, type Side } from './types'

/** ばねの硬さと減衰。頭は、少し行き過ぎて戻る */
const SPRINGS: Partial<Record<Control, [number, number]>> = {
  armLU: [110, 12.5],
  armLF: [120, 12],
  handL: [150, 12],
  armRU: [110, 12.5],
  armRF: [120, 12],
  handR: [150, 12],
  rootX: [90, 14],
  rootY: [240, 17],
  yaw: [55, 10.7],
  pitch: [55, 10.7],
  bow: [70, 14]
}
const perControl = <T>(of: (control: Control) => T) =>
  Object.fromEntries(CONTROLS.map((control) => [control, of(control)])) as Record<Control, T>

/*
 * 待っている間の体重移動と、体が遅れて付いてくる動きの式は、mesh-avatar-studio から。
 * https://github.com/shinshin86/mesh-avatar-studio
 * （MIT License, Copyright (c) 2026 Yuki Shindo。全文は public/licenses/guide-avatar.txt）
 */
/** 体重移動: 5 秒で 1 往復。0.9 秒かけて片足へ乗せ替え、1.6 秒とどまる（-0.7〜0.7） */
function weightTransfer(time: number): number {
  const seconds = 0.9
  const phase = (time + seconds / 2) % 5
  const from = phase < 2.5 ? -0.7 : 0.7
  const u = (phase % 2.5) / seconds
  return u >= 1 ? -from : from - 2 * from * u ** 3 * (10 + u * (-15 + 6 * u))
}
/** 腰 → 胸 → 頭と、順に遅れて付いてくるばね */
const TRUNK: [number, number] = [24 * 24, 2 * 0.9 * 24]

/** 下ろした腕が、待っている間に振れる上限と、内側への割合 */
const ARM_SWING = 4 * RAD
const ARM_INWARD = 0.4

/** 肩甲上腕リズム: 腕を 30 度より上げると、肩も連動して上がる。角度は、体の縦の線から（度） */
const shoulderLift = (degrees: number) =>
  (clamp(degrees - 30, 0, 60) * 0.12 + clamp(degrees - 90, 0, 60) * 0.2) * RAD

/**
 * せり（床から飛び出す登場）。深さは絵の px、時間は秒。
 * 床を離れる瞬間、ひざを伸ばす速さの一部（push）だけを残す。足し合わせると、2 倍の速さで打ち出される
 */
const STAGE = {
  depth: { stand: 1480, bust: 360 },
  sink: { stand: 0.26, bust: 0.13 },
  lift: 0.34,
  peek: 0.24,
  push: 0.5
}

interface Entrance {
  /** 出てくる姿。null なら、沈んだまま */
  view: ViewName | null
  done: () => void
  phase: 'sink' | 'peek' | 'lift' | 'land' | 'gone'
  time: number
  from: number
  depth: number
  seconds: number
}

/** 命令と時間から、骨に伝える値を決める */
export class Motion {
  private time = Math.random() * 9
  private readonly noise = [makeNoise(), makeNoise(), makeNoise(), makeNoise()]
  private readonly breathing = new Breathing()
  readonly blink = new Blink()
  readonly smile = new Smile()
  readonly lips = new Lips()
  readonly gaze = new Gaze()

  /** いまの姿勢 */
  channels: Channels = {}
  /** 顔の向き（-1.2〜1.2） */
  face: Point = [0, 0]
  /** 瞳を寄せる量と、内へ寄せる量（絵の px） */
  iris: readonly [number, number, number] = [0, 0, 0]
  /** 胸の上下。息 */
  breath = 0
  /** 頭の回る速さに遅れて付いてくる、毛先のずれ */
  hairTurn = 0
  /** 手を開いているか。腕を上げたら開く */
  readonly open: Record<Side, boolean> = { L: false, R: false }
  /** 跳ねた高さと速さ、台で動いた分（床の下なら負） */
  hop = 0
  hopSpeed = 0
  ride = 0
  /** 手で指す先 */
  pointAt: Element | null = null
  target: Element | null = null

  private readonly goals = perControl(() => 0)
  private readonly springs = perControl((c) => new Spring(...(SPRINGS[c] ?? [170, 17])))
  private track: { steps: Step[]; time: number } | null = null
  private entrance: Entrance | null = null
  private smiling = false
  private waving = 0
  private wave = 0
  private readonly weight = new Spring(14, 2 * Math.sqrt(14) * 0.9)
  private weightBefore = 0
  private readonly trunk = [0, 1, 2].map(() => ({ x: 0, v: 0 }))
  private readonly bob = new Spring(...TRUNK)
  private readonly hang = new Spring(100, 18)
  private readonly hair = new Spring(60, 5.5)
  private breathBefore = 0
  private readonly gravity: number

  constructor(
    private readonly figure: Figure,
    private readonly skeleton: Skeleton,
    private readonly camera: Camera,
    /** 床の下で、体が瞬間に移ったとき */
    private readonly onCut: (view: ViewName) => void
  ) {
    this.gravity = GRAVITY * figure.sway.scale
  }

  act(name: Gesture) {
    if (this.entrance) return
    this.rest()
    this.track = { steps: [...GESTURES[name]], time: 0 }
    if (name === 'tilt') this.gaze.lookAway(1.3)
  }

  /**
   * いまの身ぶりをやめ、行き先を基本の姿に戻す。身ぶりは「振るのをやめる」などの合図を並びの後ろに持つので、
   * 途中で替えると、それが届かずに残る。いまの姿勢と速さには触れず、ばねがなめらかに戻す
   */
  private rest() {
    this.track = this.pointAt = null
    this.gaze.lookAway(0)
    for (const control of CONTROLS) this.goals[control] = 0
    this.smiling = false
    this.waving = 0
  }

  point(target: Element | null) {
    if (target && !this.pointAt) this.rest()
    this.pointAt = target
    if (!target)
      for (const control of ['armLU', 'armRU', 'armLF', 'armRF', 'handL', 'handR'] as const)
        this.goals[control] = 0
  }

  /** 床の下へ沈み、画角を替えてから出てくる。view が null なら、沈んだまま。fresh なら、沈む所を飛ばす */
  enter(view: ViewName | null, fresh: boolean, done: () => void) {
    const now = this.camera.name
    this.rest()
    if (now === 'stand') this.track = { steps: [...CROUCH], time: 0 }
    this.entrance = {
      view,
      done,
      phase: 'sink',
      time: 0,
      from: this.ride,
      depth: STAGE.depth[now],
      seconds: STAGE.sink[now]
    }
    if (fresh) this.comeOut(this.entrance)
  }

  private comeOut(entrance: Entrance) {
    const view = entrance.view!
    entrance.depth = STAGE.depth[view]
    entrance.time = 0
    entrance.phase = view === 'stand' ? 'lift' : 'peek'
    this.ride = -entrance.depth
    this.hop = this.hopSpeed = 0
    this.goals.rootY = this.goals.bow = 0
    if (view === 'stand') {
      this.track = { steps: [...LEAP], time: 0 }
      // しゃがんだ姿から始める
      for (const [control, value] of Object.entries(LEAP[0][1]) as [Control, number][]) {
        this.goals[control] = this.springs[control].x = toGoal(control, value)
        this.springs[control].v = 0
      }
    }
    this.onCut(view)
  }

  private stepEntrance(dt: number, entrance: Entrance) {
    entrance.time += dt
    // 跳ねている途中で沈み始めたときの着地は、登場の着地ではない
    if (this.fall(dt) && entrance.phase === 'lift') entrance.phase = 'land'
    const { time, depth, phase } = entrance
    if (phase === 'sink') {
      const u = Math.min(1, time / entrance.seconds)
      this.ride = entrance.from - (depth + entrance.from) * u * u
      if (u < 1) return
      if (entrance.view) this.comeOut(entrance)
      else entrance.phase = 'gone'
    } else if (phase === 'peek') {
      // 少し行き過ぎて戻る
      const u = Math.min(1, time / STAGE.peek) - 1
      this.ride = depth * (1.9 * u ** 3 + 0.9 * u * u)
      if (u === 0) this.finish(entrance)
    } else if (phase === 'lift') {
      const u = Math.min(1, time / STAGE.lift) - 1
      this.ride = -depth * u * u
    } else if (phase === 'land' && !this.track) this.finish(entrance)
  }

  private finish(entrance: Entrance) {
    this.ride = 0
    this.entrance = null
    entrance.done()
  }

  /** 重力だけで動く 1 コマ。半コマ分の落ちも入れて、画面の更新の速さで高さが変わらないようにする。着地したら true */
  private fall(dt: number): boolean {
    if (this.hop <= 0 && this.hopSpeed <= 0) return false
    this.hop += this.hopSpeed * dt - (this.gravity * dt * dt) / 2
    this.hopSpeed -= this.gravity * dt
    if (this.hop > 0) return false
    // 着地の勢いの一部は、しゃがむ動きへ
    this.springs.rootY.v += Math.min(340, -this.hopSpeed * 0.3)
    this.hop = this.hopSpeed = 0
    return true
  }

  step(dt: number) {
    this.time += dt
    this.stepTrack(dt)
    this.stepPointing()
    const faceBefore = this.face[0]
    this.stepFace(dt)
    this.wave = lag(this.wave, this.waving, dt, 0.12)
    this.smile.step(dt, this.smiling)
    this.lips.step(dt, this.smile.level > 0.5)
    if (this.entrance) this.stepEntrance(dt, this.entrance)
    else this.fall(dt)
    this.stepBody(dt)
    const turning = (this.face[0] - faceBefore) / (dt || 1)
    const { radius, turn } = this.figure.face
    this.hairTurn = this.hair.step(-turning * 2.2 * (radius[0] / 150) * turn.yaw, dt)
  }

  private stepTrack(dt: number) {
    const { track } = this
    if (!track) return
    track.time += dt
    while (track.steps.length > 0 && track.steps[0][0] <= track.time)
      for (const [name, value] of Object.entries(track.steps.shift()![1])) {
        if (name === 'smile') this.smiling = value > 0
        else if (name === 'waving') this.waving = value
        else if (name === 'jump') {
          this.hopSpeed = value
          if (this.entrance) this.springs.rootY.v *= STAGE.push
        } else this.goals[name as Control] = toGoal(name, value)
      }
    if (track.steps.length === 0) this.track = null
  }

  /** 近い側の腕を、肩から相手へまっすぐ向ける */
  private stepPointing() {
    if (!this.pointAt) return
    const { figure, skeleton, goals } = this
    const [x, y] = this.camera.toPicture(centerOf(this.pointAt))
    const side = x < figure.size / 2 ? 'L' : 'R'
    const other = side === 'L' ? 'R' : 'L'
    const arm = figure.bones.find(({ id }) => id === `arm${side}.upper`)!
    const from = arm.pivot ?? arm.a
    const shoulder = transform(skeleton.matrixOf(arm.parent!), from)
    // 真下から測った角度
    const drawn = Math.atan2(arm.b[0] - from[0], arm.b[1] - from[1])
    const wanted = Math.atan2(x - shoulder[0], y - shoulder[1])
    const raise = (side === 'L' ? drawn - wanted : wanted - drawn) - skeleton.armPose(side) * RAD
    goals[`arm${side}U`] = clamp(raise, -0.15, 2.5)
    goals[`arm${side}F`] = 0.06
    goals[`hand${side}`] = 0
    goals[`arm${other}U`] = goals[`arm${other}F`] = goals[`hand${other}`] = 0
  }

  private stepFace(dt: number) {
    const { gaze, blink, goals, springs } = this
    const seen = this.target ?? this.pointAt
    const direction = seen && this.camera.directionTo(centerOf(seen), this.figure.face.center)
    // 見る先を大きく変えるときは、まばたきをはさむ
    if (gaze.step(dt, direction)) blink.trigger()
    // うなずくなどの身ぶりの分は、ばねで足す
    const turned = (i: 0 | 1, by: 'yaw' | 'pitch') =>
      clamp(gaze.head[i] + springs[by].step(clamp(goals[by], -1, 1), dt), -1.2, 1.2)
    this.face = [turned(0, 'yaw'), turned(1, 'pitch')]
    blink.step(dt)
  }

  private stepBody(dt: number) {
    const { time, noise, springs, goals } = this
    const talk = this.lips.speaking ? noise[2](time * 1.9) : 0
    const breath = this.breathing.step(dt)
    const p = perControl((c) =>
      c === 'yaw' || c === 'pitch' ? 0 : springs[c].step(goals[c], dt)
    ) as Record<Control, number> & Channels
    this.shiftWeight(dt, p)

    // 立ち姿のゆらぎ
    p.rootX += noise[0](time * 0.1) * 4.5 * 0.35
    p.spineR += noise[3](time * 0.09) * 0.021 * 0.35
    p.headR += noise[1](time * 0.27) * 0.03 + talk * 0.02 + this.face[0] * 0.03

    // 腕は、体が傾いても、重力でぶら下がる向きへ遅れて戻る。息でも、ごくわずかに動く
    const hang = this.hang.step(-(p.rootR + p.spineR + p.chestR) * 0.65, dt)
    const puff = (breath - 0.5) * 0.06 * ARM_SWING
    p.armLU += clamp(hang, -ARM_SWING * ARM_INWARD, ARM_SWING) + puff
    p.armRU += clamp(-hang, -ARM_SWING * ARM_INWARD, ARM_SWING) + puff
    p.armLF -= breath * 0.025 * 6 * RAD
    p.armRF -= breath * 0.025 * 6 * RAD

    // 肩は、腕の角度に連動して上がり、息にも少し遅れて付いてくる
    this.breath = (breath - 0.45) * 2
    this.breathBefore = lag(this.breathBefore, breath, dt, 0.3)
    const shrug = (this.breathBefore - 0.45) * 0.014
    p.shL = shoulderLift(p.armLU / RAD + this.skeleton.armAngle.L) + shrug
    p.shR = shoulderLift(p.armRU / RAD + this.skeleton.armAngle.R) + shrug
    for (const side of ['L', 'R'] as const) {
      const raised = (p[`arm${side}U`] + 0.6 * Math.max(0, p[`arm${side}F`])) / RAD
      // 境目で、ぱたぱた切り替わらないように、幅を持たせる
      this.open[side] = raised > (this.open[side] ? 9 : 16)
    }

    this.iris = this.irisShift()
    // 手を振る。手は、前腕に遅れて付いてくる
    p.armRF += this.wave * Math.sin(time * 16) * 0.26
    p.handR += this.wave * Math.sin(time * 16 - 0.9) * 0.4
    p.yaw = this.face[0]
    p.pitch = this.face[1] + talk * 0.12 - breath * 0.05 + p.bow * 1.1
    p.hop = this.hop + this.ride
    // 高く跳んだら、ひざを曲げて足を引き上げる
    const tuck = smoothstep(50, 140, this.hop)
    p.footLY = -125 * tuck
    p.footRY = -55 * tuck
    p.footLR = 0.34 * tuck
    p.footRR = 0.18 * tuck
    this.channels = p
  }

  /** 腰が支える足の側へ寄り、浮いた側が下がる。肩は少しだけ逆へ傾き、頭はまっすぐを保つ */
  private shiftWeight(dt: number, p: Record<Control, number>) {
    if (dt <= 0) return
    const { stance } = this.figure
    const { trunk } = this
    const weight = this.weight.step(weightTransfer(this.time), dt)
    const count = Math.ceil(dt * 240)
    const h = dt / count
    for (let n = 0; n < count; n++)
      trunk.forEach((part, i) => {
        const before = i === 0 ? weight : trunk[i - 1].x
        part.v += (TRUNK[0] * (before - part.x) - TRUNK[1] * part.v) * h
        part.x += part.v * h
      })
    // 乗せ替えの間だけ、腰が少し沈む
    const speed = Math.abs(weight - this.weightBefore) / dt
    p.rootY += this.bob.step(stance.bob * Math.min(1, speed / 1.5), dt)
    this.weightBefore = weight
    p.rootX += stance.shift * weight
    p.rootR -= stance.tilt * weight
    const keep = 1 - stance.spine
    const back = stance.tilt * (keep * trunk[1].x + weight)
    const head = -stance.tilt * keep * trunk[2].x
    p.spineR += back * 0.6
    p.chestR += back * 0.4
    p.neckR += head * 0.5
    p.headR += head * 0.5
  }

  /** 目の向きから、頭が向いた分の半分を引く。近い物ほど内へ寄せ、目を閉じる間は上へ逃がす */
  private irisShift(): readonly [number, number, number] {
    const [left, top, right, bottom] = this.figure.face.eyes[0]
    const width = right - left
    const height = bottom - top
    const { eye, fix, near } = this.gaze
    const { lid } = this.blink
    const plain = 1 - this.smile.level
    const seen = (1 - lid) * plain
    const aim = (i: 0 | 1) => clamp(eye[i] - this.face[i] * 0.5, -1, 1)
    return [
      (aim(0) * width * 0.09 + fix[0] * width * 0.05) * seen,
      (aim(1) * height * 0.05 + fix[1] * width * 0.05) * seen - lid * plain * height * 0.06,
      near * width * 0.04 * seen
    ]
  }
}

/** 息（0〜1）。周期の 4 割で吸い、ゆっくり吐き、底で少し止まる。周期は 3.2〜4.6 秒でゆらぐ */
class Breathing {
  private phase = Math.random()
  private seconds = 3.8

  step(dt: number): number {
    this.phase += dt / this.seconds
    if (this.phase >= 1) {
      this.phase -= 1
      this.seconds = 3.2 + Math.random() * 1.4
    }
    if (this.phase < 0.4) return smoothstep(0, 0.4, this.phase)
    return this.phase < 0.88 ? 1 - smoothstep(0.4, 0.88, this.phase) : 0
  }
}
