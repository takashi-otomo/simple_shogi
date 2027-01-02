import { clamp, Spring } from '../../helper/motion'
import { RAD, smoothstep, transform } from './geometry'
import { bonesUnder, type Mesh } from './mesh'
import type { Motion } from './Motion'
import type { Skeleton } from './Skeleton'
import { GRAVITY, SwayModel } from './sway/SwayModel'
import type { Figure, Point } from './types'
import { SLOTS } from './weights'

/** 前かがみで、上半身を倒す角度と、手前に来た頭が大きく見える割合 */
const BOW_ANGLE = 40 * RAD
const BOW_NEAR = 0.14
/** せりの台で動いた分を、髪と胸の揺れに伝える割合。全部を伝えると、揺れが張り付いて見える */
const STAGE_DRAG = 0.1

/** 胸郭の動き。速さと加速度は、コマの間隔のむらで跳ねないように、ならしてある */
interface ChestMotion {
  position: number[]
  roll: number
  tilt: number
  speed: number[]
  acceleration: number[]
  spin: number[]
  spinUp: number[]
}

/** 顔の向きで、絵の上の点が動く割合（横・縦）。中央ほど大きく、向いた側の奥は詰まる */
function faceTurn({ center, radius }: Figure['face'], x: number, y: number): Point {
  const fx = (x - center[0]) / radius[0]
  const fy = (y - center[1]) / radius[1]
  const dome = Math.exp(-(fx * fx + fy * fy) * 1.1)
  return [(13 / 150) * dome + 4 / 150 - (150 / 9000) * Math.min(fx * fx, 1.6), (8 / 135) * dome]
}

/** 頂点を動かす: 顔の向き → 骨 → 息と前かがみ → 胸と髪の揺れ */
export class Skin {
  /** 動かしたあとの、頂点の位置 */
  readonly positions: Float32Array
  private readonly soft: {
    bend: [Spring, Spring]
    drop: Spring
    ready: boolean
    onHead: boolean
  }[]
  private models: SwayModel[] = []
  private chest: ChestMotion | null = null
  /** 前かがみで下がった量 */
  private readonly lowered: Float32Array

  constructor(
    private readonly figure: Figure,
    private readonly mesh: Mesh,
    private readonly skeleton: Skeleton
  ) {
    this.positions = new Float32Array(mesh.count * 2)
    this.lowered = new Float32Array(mesh.count)
    const head = ['head', ...bonesUnder(figure, 'head')]
    this.soft = figure.soft.map(({ k, c, bone }) => ({
      bend: [new Spring(k, c), new Spring(k * 0.55, c * 0.8)],
      drop: new Spring(120, 9),
      ready: false,
      onHead: head.includes(bone)
    }))
  }

  /** 体が瞬間に移ったとき。揺れを、止まった状態から始め直す */
  restart() {
    this.chest = null
    for (const soft of this.soft) soft.ready = false
  }

  /** motion が null なら、動かさない立ち姿にする */
  update(dt: number, motion: Motion | null) {
    this.followBones(motion)
    if (motion) {
      const lift = this.breathe(motion.breath) + this.bow(motion.channels.bow ?? 0)
      this.swayChest(dt, motion, lift)
    }
    this.swaySoft(dt, motion)
    this.hideUnused(motion)
  }

  private followBones(motion: Motion | null) {
    const { rest, bones, shares, head, onFace, count } = this.mesh
    const { matrices } = this.skeleton
    const { face } = this.figure
    const { yaw = 0, pitch = 0 } = motion?.channels ?? {}
    const iris = motion?.iris
    const eyes = face.eyes.map(([left, top, right, bottom]) => ({
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      rx: (right - left) * 0.3,
      ry: (bottom - top) * 0.32,
      inward: (left + right) / 2 < face.center[0] ? 1 : -1
    }))
    for (let v = 0; v < count; v++) {
      const x0 = rest[v * 2]
      const y0 = rest[v * 2 + 1]
      let x = x0
      let y = y0
      if (head[v] > 0.01) {
        const [tx, ty] = faceTurn(face, x0, y0)
        x += yaw * face.radius[0] * face.turn.yaw * tx * head[v]
        y += pitch * face.radius[1] * face.turn.pitch * ty * head[v]
        if (iris && onFace[v])
          for (const eye of eyes) {
            // 目のまん中ほど、大きく寄せる
            const ex = (x0 - eye.x) / eye.rx
            const ey = (y0 - eye.y) / eye.ry
            const b = Math.exp(-(ex * ex + ey * ey)) * head[v]
            if (b <= 0.01) continue
            x += (iris[0] + eye.inward * iris[2]) * b
            y += iris[1] * b
          }
      }
      let px = 0
      let py = 0
      for (let k = v * SLOTS; k < (v + 1) * SLOTS; k++) {
        const share = shares[k]
        if (!share) break
        const m = matrices[bones[k]]
        px += share * (m[0] * x + m[2] * y + m[4])
        py += share * (m[1] * x + m[3] * y + m[5])
      }
      this.positions[v * 2] = px
      this.positions[v * 2 + 1] = py
    }
  }

  private bone = (id: string) => this.figure.bones.find((bone) => bone.id === id)!

  /** 息: 胸から上を上下させる。腕は、手の先まで胸と一緒に動かす。戻り値は、胸が動いた量 */
  private breathe(breath: number): number {
    const { rest, limbs, count } = this.mesh
    const bottom = this.bone('chest').a[1]
    const lift = -breath * 2.2
    for (let v = 0; v < count; v++) {
      const upper = 1 - smoothstep(bottom - 40, bottom + 90, rest[v * 2 + 1])
      this.positions[v * 2 + 1] += lift * (upper + (1 - upper) * limbs[v])
    }
    return lift
  }

  /**
   * 前かがみ: 腰を軸に、上半身を手前へ倒す。正面からは、胴は倒した分だけ縦に縮み、頭は縮まずに下がって少し大きく見え、
   * 腕と三つ編みは重さでまっすぐ下がる。戻り値は、胸が下がった量
   */
  private bow(bow: number): number {
    if (Math.abs(bow) <= 0.002) return 0
    const { rest, head, limbs, count, soft } = this.mesh
    const { positions, lowered } = this
    const { center } = this.figure.face
    const hips = this.bone('hips')
    const neck = this.bone('neck')
    const angle = bow * BOW_ANGLE
    const shrink = 1 - Math.cos(angle)
    const near = Math.sin(angle) * BOW_NEAR
    const hipY = (hips.a[1] + hips.b[1]) / 2
    const shoulderY = this.bone('chest').b[1]
    const tall = hipY - center[1]
    const middle = transform(this.skeleton.matrixOf('hips'), [center[0], hipY])[0]
    const above = (y: number) => 1 - smoothstep(hipY - 120, hipY + 30, y)
    const trunk = (y: number) => above(y) * (hipY - y) * shrink
    const arms = {
      drop: (hipY - shoulderY) * shrink,
      scale: 1 + (near * (hipY - shoulderY)) / tall
    }
    const headDrop = (hipY - (neck.pivot ?? neck.a)[1]) * shrink + Math.sin(angle) * 20
    for (let v = 0; v < count; v++) {
      const y = rest[v * 2 + 1]
      const onHead = head[v]
      const onArm = Math.max(0, limbs[v] - onHead)
      const onTrunk = 1 - onHead - onArm
      const drop =
        onTrunk * trunk(y) + onArm * arms.drop + onHead * (headDrop + (y - center[1]) * near * 0.5)
      const scale =
        onTrunk * (1 + near * above(y) * clamp((hipY - y) / tall, 0, 1.2)) +
        onArm * arms.scale +
        onHead * (1 + near)
      lowered[v] = drop
      positions[v * 2 + 1] += drop
      positions[v * 2] = middle + (positions[v * 2] - middle) * scale
    }
    // 頭から下がる髪は、胴の網に重なっていても、頭と同じだけ下げる
    this.figure.soft.forEach(({ bone }, i) => {
      if (bone !== 'head') return
      for (let k = 0; k < soft[i].length; k += 3) {
        const v = soft[i][k]
        const more = (headDrop - lowered[v]) * soft[i][k + 1]
        positions[v * 2 + 1] += more
        lowered[v] += more
      }
    })
    return trunk(this.figure.sway.origin[1])
  }

  /** 胸の骨の動きから、胸郭にかかる力を作って渡し、返ってきた 19 点のずれを頂点に配る */
  private swayChest(dt: number, motion: Motion, lift: number) {
    const { origin, scale, adult, softness, damping } = this.figure.sway
    const matrix = this.skeleton.matrixOf('chest')
    const [x, y] = transform(matrix, origin)
    const position = [x / scale, -(y + lift + motion.ride * (1 - STAGE_DRAG)) / scale]
    const roll = -Math.atan2(matrix[1], matrix[0])
    const tilt = (motion.channels.bow ?? 0) * BOW_ANGLE
    const before = this.chest
    if (!before || dt <= 0) {
      // せりから打ち出された所なら、その速さで、宙にある
      this.chest = {
        position,
        roll,
        tilt,
        speed: [0, motion.hopSpeed / scale],
        acceleration: [0, motion.hopSpeed ? -GRAVITY : 0],
        spin: [0, 0, 0],
        spinUp: [0, 0, 0]
      }
      this.models = this.mesh.sway.map(
        ({ side }) => new SwayModel({ adult, side, softness, damping })
      )
      return
    }
    const ratio = 1 - Math.exp(-dt / 0.035)
    /** 前の値からの変わる速さへ、一次遅れで近づける */
    const rate = (now: number[], last: number[], smoothed: number[], limit = Infinity) =>
      smoothed.map((value, i) =>
        clamp(value + ((now[i] - last[i]) / dt - value) * ratio, -limit, limit)
      )
    const speed = rate(position, before.position, before.speed)
    const acceleration = rate(speed, before.speed, before.acceleration, 30)
    const rolling = (roll - before.roll) / dt
    const tilting = (tilt - before.tilt) / dt
    const spin = [tilting, rolling * Math.sin(tilt), rolling * Math.cos(tilt)].map(
      (value, i) => before.spin[i] + (value - before.spin[i]) * ratio
    )
    const spinUp = rate(spin, before.spin, before.spinUp, 200)
    this.chest = { position, roll, tilt, speed, acceleration, spin, spinUp }

    const axes = bodyAxes(roll, tilt)
    const force = axes.map(
      (axis) => -axis[0] * acceleration[0] + axis[1] * (-acceleration[1] - GRAVITY)
    )
    const drive = [...force, ...spin, ...spinUp]
    this.mesh.sway.forEach((patch, n) =>
      this.spread(patch, this.models[n].step(dt, drive), axes, scale)
    )
  }

  /** 19 点のずれ（m）を、頂点に配る。絵は正面なので、奥行きのずれは、前に傾いたときだけ見える */
  private spread(
    { vertices, shares }: Mesh['sway'][number],
    shifts: number[],
    [left, up, front]: number[][],
    scale: number
  ) {
    const points = shifts.length / 3
    vertices.forEach((v, i) => {
      let x = 0
      let y = 0
      let z = 0
      for (let k = 0; k < points; k++) {
        const share = shares[i * points + k]
        if (share <= 1e-4) continue
        x += share * shifts[k * 3]
        y += share * shifts[k * 3 + 1]
        z += share * shifts[k * 3 + 2]
      }
      this.positions[v * 2] += (x * left[0] + y * up[0] + z * front[0]) * scale
      this.positions[v * 2 + 1] -= (x * left[1] + y * up[1] + z * front[1]) * scale
    })
  }

  /** 髪と裾: 付け根の動きを、ばねが遅れて追う。先ほど大きく動く */
  private swaySoft(dt: number, motion: Motion | null) {
    this.figure.soft.forEach(({ bone, anchor, gain, gainY = 0.5, max }, i) => {
      const state = this.soft[i]
      const [near, far] = state.bend
      const [x, stageY] = transform(this.skeleton.matrixOf(bone), anchor)
      const y = stageY + (motion?.ride ?? 0) * (1 - STAGE_DRAG)
      if (!motion || !state.ready) {
        for (const [spring, at] of [
          [near, x],
          [far, x],
          [state.drop, y]
        ] as const) {
          spring.x = at
          spring.v = 0
        }
        state.ready = motion !== null
        return
      }
      const turn = state.onHead ? motion.hairTurn : 0
      const root = clamp((near.step(x, dt) - x) * gain + turn, -max, max)
      const tip = clamp((far.step(x, dt) - x) * gain * 1.5 + turn * 1.5, -max * 1.5, max * 1.5)
      const drop = clamp((state.drop.step(y, dt) - y) * gainY, -max, max)
      const list = this.mesh.soft[i]
      for (let k = 0; k < list.length; k += 3) {
        const [v, share, along] = [list[k], list[k + 1], list[k + 2]]
        this.positions[v * 2] += share * (root * along + (tip - root) * along * along)
        this.positions[v * 2 + 1] += share * drop * along
      }
    })
  }

  /** 手の向きで描き分けるパーツのうち、使わないほうは、画面の外へ出す */
  private hideUnused(motion: Motion | null) {
    for (const { vertex, show, side } of this.mesh.swaps)
      if ((show === 'open') !== (motion?.open[side] ?? false))
        this.positions[vertex * 2] = this.positions[vertex * 2 + 1] = 1e7
  }
}

/** 体の軸（左・上・前）の、画面での向き（x は右、y は上、z は手前） */
function bodyAxes(roll: number, tilt: number): number[][] {
  const [c, s] = [Math.cos(roll), Math.sin(roll)]
  const [near, far] = [Math.sin(tilt), Math.cos(tilt)]
  return [
    [c, s, 0],
    [-s * far, c * far, near],
    [s * near, -c * near, far]
  ]
}
