import { clamp, lag, makeNoise, Spring } from '../../helper/motion'
import { centerOf, type Camera, type ViewName } from '../../fullbody/engine/Camera'
import { Blink, Lips } from '../../fullbody/engine/expression'
import { Gaze } from '../../fullbody/engine/Gaze'
import { RAD, smoothstep } from '../../fullbody/engine/geometry'
import type { Gesture } from '../../fullbody/engine/gestures'
import type { Point } from '../../fullbody/engine/types'
import { armTurns, REST_ARM, SIDES, type Arm } from './arms'
import {
  POINTING,
  STEPS,
  type Face,
  type Goal,
  type MoveName,
  type Step,
  type Triple
} from './gestures'
import { Hair } from './Hair'
import { Mover, NECK, SPINE } from './Mover'
import { METER } from './scale'
import { Skirt } from './Skirt'
import type { Skeleton } from './Skeleton'
import { Sway } from './Sway'
import { Train } from './Train'

/** 顔の形の名前（モデルの morph）ごとの濃さ */
export type Morphs = Readonly<Record<string, number>>

/** ばねの硬さと減衰。腕は、付け根ほど先に、指ほど後に動く */
const TRUNK_SPRINGS = { spine: [70, 13], head: [110, 15] } as const
const ARM_SPRINGS: readonly (readonly [number, number])[] = [
  [130, 17],
  [130, 17],
  [110, 15],
  [110, 15],
  [90, 15],
  [160, 22],
  [160, 22]
]

const armNumbers = ({ upper, fore, twist, curl, index }: Arm) => [
  ...upper,
  ...fore,
  twist,
  curl,
  index
]
const armOf = ([a, b, c, d, twist, curl, index]: readonly number[]): Arm => ({
  upper: [a, b],
  fore: [c, d],
  twist,
  curl,
  index
})

/** せり。深さは m、時間は秒。ナル（Motion.ts）とそろえる */
const STAGE = {
  depth: { stand: 1.95, bust: 0.5 },
  sink: { stand: 0.26, bust: 0.13 },
  lift: 0.34,
  peek: 0.24,
  /** 飛び出してから、立ち終えるまで */
  land: 1.35
}
interface Entrance {
  /** 出てくる姿。null なら、沈んだまま */
  readonly view: ViewName | null
  readonly done: () => void
  phase: 'sink' | 'peek' | 'lift' | 'gone'
  time: number
  from: number
  depth: number
  readonly seconds: number
}

interface Playing {
  readonly name: MoveName
  time: number
  weight: number
  on: boolean
}

/** 笑顔でいる長さ（秒） */
const SMILING = 2.6
/** 人物の左肩の、画面での位置 */
const SHOULDER: Point = [0.17 * METER, -1.4 * METER]
const ZERO: Triple = [0, 0, 0]

/** 命令と時間から、骨と顔を動かす */
export class Performer {
  readonly lips = new Lips()
  target: Element | null = null
  /** 台で動いた分と、跳んでいる高さ（m） */
  ride = 0
  air = 0
  morphs: Morphs = {}

  private time = Math.random() * 9
  private readonly noise = [makeNoise(), makeNoise(), makeNoise()]
  private readonly blink = new Blink()
  private readonly gaze = new Gaze()
  private face: Face = 'smile'
  private wantedFace: Face = 'smile'
  private readonly faces = { smile: 1, joy: 0 }
  private talking = 0

  private goals: { spine: Triple; head: Triple; left: Arm; right: Arm } = {
    spine: ZERO,
    head: ZERO,
    left: REST_ARM,
    right: REST_ARM
  }
  private readonly trunk = {
    spine: ZERO.map(() => new Spring(...TRUNK_SPRINGS.spine)),
    head: ZERO.map(() => new Spring(...TRUNK_SPRINGS.head))
  }
  private readonly arms = { left: armSprings(), right: armSprings() }
  private track: { steps: Step[]; time: number } | null = null
  private pointAt: Element | null = null
  private playing: Playing[] = []
  private entrance: Entrance | null = null

  private readonly mover: Mover
  private readonly hair: Hair
  private readonly skirt: Skirt
  private readonly train: Train
  private readonly sway: Sway

  constructor(
    private readonly skeleton: Skeleton,
    private readonly camera: Camera,
    private readonly person: { readonly eye: number; readonly short: boolean },
    /** 床の下で、体が瞬間に移ったとき */
    private readonly onCut: (view: ViewName) => void
  ) {
    this.mover = new Mover(skeleton)
    this.hair = new Hair(skeleton)
    this.skirt = new Skirt(skeleton)
    this.train = new Train(skeleton)
    this.sway = new Sway(skeleton)
  }

  act(name: Gesture) {
    if (this.entrance) return
    this.rest()
    const stands = this.camera.name === 'stand'
    if (name === 'wave' || name === 'joy') {
      const tall = name === 'joy' && this.person.short ? 'joyShort' : name
      this.play(stands ? tall : `${name}Bust`)
      this.track = {
        steps: [
          [0, { face: 'joy' }],
          [SMILING, { face: 'smile' }]
        ],
        time: 0
      }
    } else this.track = { steps: [...STEPS[this.camera.name][name]], time: 0 }
    if (name === 'tilt') this.gaze.lookAway(1.3)
  }

  /** 指す間は、相手が動いても付いていく */
  point(target: Element | null) {
    if (target && !this.pointAt) {
      this.rest()
      this.aim(POINTING)
    } else if (!target && this.pointAt) this.rest()
    this.pointAt = target
  }

  /** 床の下へ沈み、画角を替えてから出てくる。view が null なら、沈んだまま。fresh なら、沈む所を飛ばす */
  enter(view: ViewName | null, fresh: boolean, done: () => void) {
    const now = this.camera.name
    this.rest()
    if (now === 'stand' && !fresh) this.aim({ spine: [10, 0, 0] })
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

  step(dt: number) {
    this.time += dt
    if (this.entrance) this.stepEntrance(dt, this.entrance)
    this.stepTrack(dt)
    this.stepFace(dt)
    this.skeleton.reset()
    this.stepTrunk(dt)
    this.stepMoves(dt)
    this.hair.step(dt)
    this.skirt.step(dt)
    this.train.step(dt)
    this.train.flutter(this.time)
    this.sway.step(dt)
  }

  /** いまの身ぶりをやめ、行き先を基本の姿に戻す。姿勢は、ばねがなめらかに戻す */
  private rest() {
    this.track = this.pointAt = null
    this.gaze.lookAway(0)
    this.goals = { spine: ZERO, head: ZERO, left: REST_ARM, right: REST_ARM }
    this.look('smile')
    for (const move of this.playing) move.on = false
  }

  private aim({ face, left, right, ...trunk }: Goal) {
    const { goals } = this
    this.goals = {
      ...goals,
      ...trunk,
      left: { ...goals.left, ...left },
      right: { ...goals.right, ...right }
    }
    if (face) this.look(face)
  }

  /** 表情は、まばたきで目を閉じた瞬間に替える */
  private look(face: Face) {
    if (face === this.wantedFace) return
    this.wantedFace = face
    this.blink.trigger()
  }

  private play(name: MoveName, weight = 0) {
    for (const move of this.playing) move.on = false
    this.playing.push({ name, time: 0, weight, on: true })
  }

  private comeOut(entrance: Entrance) {
    const view = entrance.view!
    entrance.depth = STAGE.depth[view]
    entrance.time = 0
    entrance.phase = view === 'stand' ? 'lift' : 'peek'
    this.ride = -entrance.depth
    this.aim({ spine: ZERO })
    this.playing = []
    if (view === 'stand') {
      this.play(this.person.short ? 'leapShort' : 'leap', 1)
      this.look('joy')
    }
    this.onCut(view)
  }

  private stepEntrance(dt: number, entrance: Entrance) {
    entrance.time += dt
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
      if (time > STAGE.land) this.finish(entrance)
    }
  }

  private finish(entrance: Entrance) {
    this.ride = 0
    this.entrance = null
    entrance.done()
  }

  private stepTrack(dt: number) {
    const { track } = this
    if (track) {
      track.time += dt
      while (track.steps.length > 0 && track.steps[0][0] <= track.time)
        this.aim(track.steps.shift()![1])
      if (track.steps.length === 0) this.track = null
    }
    if (!this.pointAt) return
    // 肩から相手へ、腕を向ける。真下から測った角度
    const [x, y] = this.camera.toPicture(centerOf(this.pointAt))
    const raise = Math.atan2(Math.max(20, x - SHOULDER[0]), y - SHOULDER[1]) / RAD
    const angle = clamp(raise, 35, 140)
    this.aim({ left: { upper: [angle - 8, 24], fore: [angle + 4, 18] } })
  }

  private stepFace(dt: number) {
    const { gaze, blink, lips, faces } = this
    const eyes: Point = [0, -this.person.eye * METER]
    const seen = this.target && this.camera.directionTo(centerOf(this.target), eyes)
    // 見る先を大きく変えるときは、まばたきをはさむ
    if (gaze.step(dt, seen)) blink.trigger()
    blink.step(dt)
    if (blink.lid > 0.6) this.face = this.wantedFace
    lips.step(dt, false)
    this.talking = lag(this.talking, lips.speaking ? 1 : 0, dt, 0.08)
    for (const face of ['smile', 'joy'] as const)
      faces[face] = lag(faces[face], face === this.face ? 1 : 0, dt, 0.05)
    const quiet = 1 - this.talking * 0.5
    const joy = faces.joy * quiet
    // 頭が向いた分だけ、目は戻る
    const aside = (i: 0 | 1, tremble: number) =>
      clamp(gaze.eye[i] * 1.3 - gaze.head[i] * 0.6 + gaze.fix[i] * tremble, -1, 1)
    const [x, y] = [aside(0, 0.06), aside(1, 0.06)]
    const { a, i, u, e, o } = lips.levels
    this.morphs = {
      smile: faces.smile * quiet,
      joy,
      blink: blink.lid * (1 - joy),
      aa: a * 0.8,
      ih: i * 0.8,
      ou: u * 0.8,
      ee: e * 0.8,
      oh: o * 0.8,
      // 目の向きは、人物から見た左右
      lookLeft: Math.max(0, x),
      lookRight: Math.max(0, -x),
      lookDown: Math.max(0, y),
      lookUp: Math.max(0, -y)
    }
  }

  private stepTrunk(dt: number) {
    const { time, noise, skeleton, goals } = this
    const follow = (springs: readonly Spring[], to: readonly number[]) =>
      springs.map((spring, i) => spring.step(to[i], dt))
    const spine = follow(this.trunk.spine, goals.spine).map((x) => x * RAD)
    const head = follow(this.trunk.head, goals.head).map((x) => x * RAD)
    const breath = 0.5 - 0.5 * Math.cos(time * Math.PI * 0.5)
    const lean = noise[0](time * 0.33) * 0.02
    const [turnX, turnY] = this.gaze.head
    for (const [bone, share] of Object.entries(SPINE)) {
      const lowest = bone === 'spine'
      skeleton.turn(
        bone,
        spine[0] * share - (lowest ? 0 : 0.012 * breath),
        (spine[1] + turnX * 0.08) * share,
        spine[2] * share + (lowest ? lean : 0)
      )
    }
    const nod = noise[1](time * 0.29) * 0.022 + turnY * 0.14 + head[0]
    const yaw = turnX * 0.34 + head[1]
    const roll = noise[2](time * 0.31) * 0.028 - lean * 0.5 + head[2]
    for (const [bone, share] of Object.entries(NECK))
      skeleton.turn(bone, nod * share, yaw * share, roll * share)
    const chest = skeleton.poseOf(skeleton.get('upperChest')).turn
    for (const each of SIDES) {
      const arm = armOf(follow(this.arms[each.side], armNumbers(goals[each.side])))
      for (const [bone, turn] of armTurns(skeleton, chest, each, arm, 0.018 * breath))
        skeleton.find(bone)?.quaternion.multiply(turn)
    }
  }

  private stepMoves(dt: number) {
    this.air = 0
    for (const move of this.playing) {
      const seconds = this.mover.secondsOf(move.name)
      move.time += dt
      if (move.time >= seconds) move.on = false
      move.weight = clamp(move.weight + (move.on ? dt : -dt) / 0.25, 0, 1)
      const weight = smoothstep(0, 1, move.weight)
      const at = Math.min(move.time, seconds)
      this.mover.apply(move.name, at, weight)
      this.air = Math.max(this.air, this.mover.airOf(move.name, at) * weight)
    }
    this.playing = this.playing.filter(({ on, weight }) => on || weight > 0)
  }
}

/** 下ろした腕から始まる、ばねの組 */
function armSprings() {
  return armNumbers(REST_ARM).map((value, i) => {
    const spring = new Spring(...ARM_SPRINGS[i])
    spring.x = value
    return spring
  })
}
