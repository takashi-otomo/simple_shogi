import { Matrix3, Quaternion, Vector3, type Bone } from 'three'
import coefficients from '../../fullbody/engine/sway/coefficients.json'
import { GRAVITY, restOf, SWAY_POINTS, SwayModel } from '../../fullbody/engine/sway/SwayModel'
import type { Pose, Skeleton } from './Skeleton'

/** 休めの姿勢での、人物の左の胸の中心（m） */
const CENTER = new Vector3(0.066, 1.254, 0.08)
const SOFTNESS = 1.25
const DAMPING = 0.6
/** これより間があいたら、立って止まった所からやり直す（秒） */
const SKIP = 0.09

const COUNT = SWAY_POINTS.length
const average = (points: readonly Vector3[]) =>
  points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length)

/** 片側の胸。19 点のずれに、いちばん近い「ずらす + 回す」を、骨に付ける */
class Breast {
  private readonly model: SwayModel
  /** 19 点の、その中心からの位置 */
  private readonly points: readonly Vector3[]
  private readonly inverse = new Matrix3()
  private readonly pivot: Vector3

  constructor(
    private readonly skeleton: Skeleton,
    private readonly bone: Bone,
    side: 'L' | 'R'
  ) {
    this.model = new SwayModel({ adult: true, side, softness: SOFTNESS, damping: DAMPING })
    const sign = side === 'L' ? 1 : -1
    const mirrored = ([x, y, z]: readonly number[]) => new Vector3(sign * x, y, z)
    const rest = SWAY_POINTS.map((point) => mirrored(restOf(point)))
    const middle = average(rest)
    this.points = rest.map((point) => point.clone().sub(middle))
    const inertia = new Array<number>(9).fill(0)
    for (const point of this.points) {
      const p = point.toArray()
      for (let i = 0; i < 9; i++) {
        const [row, column] = [Math.floor(i / 3), i % 3]
        inertia[i] += (row === column ? point.lengthSq() : 0) - p[row] * p[column]
      }
    }
    this.inverse.fromArray(inertia).invert()
    const center = mirrored(CENTER.toArray())
    const offset = middle.sub(mirrored(coefficients.dynamics.center))
    this.pivot = skeleton.restPoint(bone).sub(center).sub(offset)
  }

  step(dt: number, drive: readonly number[]) {
    const shifts = this.model.step(dt, drive)
    const slide = new Vector3()
    const turn = new Vector3()
    this.points.forEach((point, i) => {
      const shift = new Vector3().fromArray(shifts, i * 3)
      slide.addScaledVector(shift, 1 / COUNT)
      turn.add(shift.cross(point).negate())
    })
    turn.applyMatrix3(this.inverse)
    this.bone.position
      .copy(this.skeleton.placeOf(this.bone))
      .add(slide)
      .add(turn.clone().cross(this.pivot))
    const angle = turn.length()
    if (angle > 1e-9)
      this.bone.quaternion.premultiply(
        new Quaternion().setFromAxisAngle(turn.divideScalar(angle), angle)
      )
  }
}

interface Motion extends Pose {
  readonly speed: Vector3
  readonly push: Vector3
  readonly spin: Vector3
  readonly spinUp: Vector3
}

/** 胸の揺れ。胸郭の動きを NatuPy の式（SwayModel）に入れる。大人の人物だけに使う */
export class Sway {
  private breasts: readonly Breast[] = []
  private before: Motion | null = null
  private readonly chest: Bone
  /** 式の原点の、胸の骨から見た位置 */
  private readonly origin: Vector3

  constructor(private readonly skeleton: Skeleton) {
    this.chest = skeleton.get('upperChest')
    const [, y, z] = coefficients.dynamics.center
    this.origin = new Vector3(0, CENTER.y - y, CENTER.z - z).sub(skeleton.restPoint(this.chest))
    this.restart()
  }

  /** 立って止まっている所から、始め直す */
  restart() {
    const { skeleton } = this
    this.before = null
    this.breasts = (['L', 'R'] as const).flatMap((side) => {
      const bone = skeleton.find(`J_bust_${side}`)
      return bone ? [new Breast(skeleton, bone, side)] : []
    })
  }

  step(dt: number) {
    if (dt > SKIP) return this.restart()
    if (dt <= 0) return
    const { at: chestAt, turn } = this.skeleton.poseOf(this.chest)
    const at = this.origin.clone().applyQuaternion(turn).add(chestAt)
    const { before } = this
    if (!before) {
      const still = () => new Vector3()
      this.before = { at, turn, speed: still(), push: still(), spin: still(), spinUp: still() }
      return
    }
    // 位置と向きの差から、速さと加速度を出す。コマの間隔のむらで跳ねないよう、一次遅れを 2 回かける
    const share = 1 - Math.exp(-dt / 0.035)
    const rate = (now: Vector3, then: Vector3) => now.clone().sub(then).divideScalar(dt)
    const near = (from: Vector3, to: Vector3) => from.clone().lerp(to, share)
    const speed = near(before.speed, rate(at, before.at))
    const push = near(before.push, rate(speed, before.speed)).clampLength(0, 30)
    const spin = near(before.spin, turning(before.turn, turn).divideScalar(dt))
    const spinUp = near(before.spinUp, rate(spin, before.spin)).clampLength(0, 200)
    this.before = { at, turn, speed, push, spin, spinUp }
    const inside = turn.clone().invert()
    const drive = [new Vector3(0, -GRAVITY, 0).sub(push), spin, spinUp].flatMap((v) =>
      v.clone().applyQuaternion(inside).toArray()
    )
    for (const breast of this.breasts) breast.step(dt, drive)
  }
}

/** from から to へ回った分。軸の向きに、角度（ラジアン）の長さを持つ */
function turning(from: Quaternion, to: Quaternion): Vector3 {
  const { x, y, z, w } = to.clone().multiply(from.clone().invert())
  const axis = new Vector3(x, y, z).multiplyScalar(w < 0 ? -1 : 1)
  if (axis.lengthSq() < 1e-16) return new Vector3()
  return axis.setLength(2 * Math.acos(Math.min(1, Math.abs(w))))
}
