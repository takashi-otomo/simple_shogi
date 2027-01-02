import { Matrix4, Quaternion, Vector3, type Bone } from 'three'
import { smoothstep } from '../../fullbody/engine/geometry'
import { lerp } from '../../helper/motion'
import { yawOf, type Skeleton } from './Skeleton'

/** 脚と腰の太さ（m） */
const THICK = { thigh: 0.112, shin: 0.085, pelvis: 0.125 }
/** これより間があいたら、揺れをやめて、その場の形から始める（秒） */
const SKIP = 0.09
/** 節の回る速さの上限（ラジアン/秒）。目標が急に変わっても、布が飛ばない */
const FASTEST = 10
const DOWN = new Vector3(0, -1, 0)

/** 布が避ける、太さのある線。out は、布がいるはずの側 */
interface Limb {
  readonly from: Vector3
  readonly to: Vector3
  readonly out: Vector3
  /** 節ごとの太さ */
  readonly thick: readonly number[]
  /** 押し出す強さ */
  readonly force: number
}

/** 腰から下がる、布の 1 列 */
interface Column {
  readonly bones: readonly Bone[]
  /** 休めの姿勢での、節の位置。最後は、すその先 */
  readonly rest: readonly Vector3[]
  readonly root: Vector3
  readonly out: Vector3
  readonly lengths: readonly number[]
  /** 左の脚に付いていく割合 */
  readonly left: number
  /** 太ももに載る割合（前ほど大きい）と、脚の間にある割合 */
  readonly lap: number
  readonly between: number
  /** 休めの姿勢の布より外へは押し出さないように、節ごとに細くした太さ */
  readonly thick: readonly (readonly [thigh: number, shin: number, pelvis: number])[]
  /** 休めの姿勢での、布の面の向きの逆 */
  faces: readonly Quaternion[]
}

/** 布の、いまの様子 */
interface Cloth {
  readonly points: Vector3[]
  readonly chased: Vector3[]
  readonly speeds: Vector3[]
  readonly pushed: Vector3[]
  readonly ways: Vector3[]
}

interface Leg {
  readonly hip: Vector3
  readonly knee: Vector3
  readonly ankle: Vector3
  readonly thighTurn: Quaternion
  readonly shinTurn: Quaternion
  /** 前へ上げている度合い（0〜1） */
  readonly raised: number
}

/** 点から線への向き */
function fromLine(point: Vector3, from: Vector3, to: Vector3) {
  const along = to.clone().sub(from)
  const t = Math.min(1, Math.max(0, point.clone().sub(from).dot(along) / along.lengthSq()))
  return { along, offset: point.clone().sub(from).addScaledVector(along, -t) }
}

/** 節 i を、脚と腰の外へ出す */
function pushOut(point: Vector3, limbs: readonly Limb[], i: number) {
  for (const { from, to, out, thick, force } of limbs) {
    const { along, offset } = fromLine(point, from, to)
    const way = out.clone().addScaledVector(along, -out.dot(along) / along.lengthSq())
    const size = way.length()
    if (size < 1e-3) continue
    const radius = thick[i] * smoothstep(0.1, 0.6, size)
    way.divideScalar(size)
    const outward = offset.dot(way)
    const aside = Math.max(0, offset.lengthSq() - outward * outward)
    if (aside >= radius * radius) continue
    const lack = Math.sqrt(radius * radius - aside) - outward
    // 太さの端では弱め、境目で跳ばないようにする
    const fade = 1 - smoothstep(0.75, 1, Math.sqrt(aside) / radius)
    if (lack > 0) point.addScaledVector(way, lack * force * fade)
  }
}

/** ひざ丈のスカート（J_skirt<列>_<節>）。足を曲げると、前の布が太ももに載ってひざで折れ、後ろは下がる */
export class Skirt {
  private readonly columns: readonly Column[]
  private cloths: Cloth[] = []

  constructor(private readonly skeleton: Skeleton) {
    this.columns = this.findColumns()
    for (const [i, column] of this.columns.entries())
      column.faces = column.bones.map((_, k) =>
        this.faceOf(i, k, (c, j) => this.columns[c].rest[j]).invert()
      )
  }

  restart() {
    this.cloths = []
  }

  step(dt: number) {
    const { columns, skeleton } = this
    if (columns.length === 0) return
    const hips = skeleton.poseOf(skeleton.get('hips'))
    const yaw = yawOf(hips.turn)
    const legs = { left: this.legOf('left'), right: this.legOf('right') }
    const shapes = columns.map((column) => this.shapeOf(column, hips, yaw, legs))
    if (this.cloths.length === 0 || dt > SKIP) this.cloths = shapes.map(({ goal }) => settle(goal))
    else if (dt > 0)
      shapes.forEach(({ goal, limbs }, i) => chase(this.cloths[i], columns[i], goal, limbs, dt))
    this.place(hips)
  }

  private findColumns(): Column[] {
    const { skeleton } = this
    const rest = (name: string) => skeleton.restPoint(skeleton.get(name))
    const chains: Bone[][] = []
    for (const name of skeleton.names) {
      const found = /^J_skirt(\d+)_(\d+)$/.exec(name)
      if (found) (chains[Number(found[1])] ??= [])[Number(found[2]) - 1] = skeleton.get(name)
    }
    if (chains.length === 0) return []
    const hip = rest('hips')
    const line = (joint: string, left: number) =>
      rest(`right${joint}`).lerp(rest(`left${joint}`), left)
    return chains.map((bones) => {
      const points = bones.map((bone) => skeleton.restPoint(bone))
      points.push(points.at(-1)!.clone().multiplyScalar(2).sub(points.at(-2)!))
      const out = points.at(-1)!.clone().sub(hip).setY(0).normalize()
      const left = smoothstep(-0.45, 0.45, out.x)
      const [top, knee, ankle] = ['UpperLeg', 'LowerLeg', 'Foot'].map((joint) => line(joint, left))
      const fit = (point: Vector3, from: Vector3, to: Vector3, most: number) =>
        Math.min(most, fromLine(point, from, to).offset.length() * 0.97)
      return {
        bones,
        rest: points,
        root: points[0].clone().sub(hip),
        out,
        lengths: points.slice(1).map((point, i) => point.distanceTo(points[i])),
        left,
        lap: smoothstep(-0.62, 0.55, out.z),
        between: out.z > 0 ? Math.exp(-((out.x / 0.36) ** 2)) : 0,
        thick: points.map(
          (point) =>
            [
              fit(point, top, knee, THICK.thigh),
              fit(point, knee, ankle, THICK.shin),
              fit(point, rest('rightUpperLeg'), rest('leftUpperLeg'), THICK.pelvis)
            ] as const
        ),
        faces: []
      }
    })
  }

  private legOf(side: 'left' | 'right'): Leg {
    const { skeleton } = this
    const [thigh, shin, foot] = ['UpperLeg', 'LowerLeg', 'Foot'].map((joint) =>
      skeleton.poseOf(skeleton.get(side + joint))
    )
    const drop = (thigh.at.y - shin.at.y) / thigh.at.distanceTo(shin.at)
    return {
      hip: thigh.at,
      knee: shin.at,
      ankle: foot.at,
      thighTurn: thigh.turn,
      shinTurn: shin.turn,
      raised: smoothstep(0.25, 1.15, Math.acos(Math.min(1, Math.max(-1, drop))))
    }
  }

  /** 左右の脚を混ぜた 1 本の脚に沿わせて、腰から順に置いた、布の行き先 */
  private shapeOf(
    column: Column,
    hips: { at: Vector3; turn: Quaternion },
    yaw: Quaternion,
    { left, right }: Record<'left' | 'right', Leg>
  ): { goal: Vector3[]; limbs: Limb[] } {
    const mix = (key: 'hip' | 'knee' | 'ankle') => right[key].clone().lerp(left[key], column.left)
    const [hip, knee, ankle] = [mix('hip'), mix('knee'), mix('ankle')]
    const turned = (key: 'thighTurn' | 'shinTurn') =>
      column.out.clone().applyQuaternion(right[key].clone().slerp(left[key], column.left))
    const bent = lerp(right.raised, left.raised, column.left)
    const onLap = bent * column.lap
    const behind = bent * (1 - column.lap)
    const gap = bent * column.between
    const thigh = knee.clone().sub(hip)
    const fold = thigh.length() * (1 - 0.42 * gap)
    thigh.normalize()
    const shin = ankle.clone().sub(knee).normalize().lerp(DOWN, gap).normalize()
    const aside = new Vector3(column.out.x, 0, 0).applyQuaternion(yaw)
    const puff = 1 + 0.62 * behind
    const limbs: Limb[] = [
      {
        from: hip,
        to: knee,
        out: turned('thighTurn'),
        thick: column.thick.map(([r]) => r * puff),
        force: 1 - gap
      },
      {
        from: knee,
        to: ankle,
        out: turned('shinTurn'),
        thick: column.thick.map(([, r]) => r),
        force: 1 - gap
      },
      {
        from: right.hip,
        to: left.hip,
        out: column.out.clone().applyQuaternion(hips.turn),
        thick: column.thick.map(([, , r]) => r * puff),
        force: 1
      }
    ]
    const goal = [
      column.root
        .clone()
        .addScaledVector(column.out, 0.042 * behind)
        .applyQuaternion(hips.turn)
        .add(hips.at)
    ]
    column.lengths.forEach((length, k) => {
      const from = goal[k]
      const way = column.rest[k + 1].clone().sub(column.rest[k]).applyQuaternion(yaw)
      way.x *= 1 - 0.6 * bent
      way.z *= 1 - 0.6 * bent
      if (onLap > 0) {
        const past = smoothstep(-0.04, 0.06, from.clone().sub(hip).dot(thigh) + length / 2 - fold)
        const along = thigh.clone().lerp(shin, past).addScaledVector(aside, 0.22)
        along.y -= 0.12
        way.normalize().lerp(along.normalize(), onLap).normalize().multiplyScalar(length)
      }
      const point = from.clone().add(way)
      for (let i = 0; i < 4; i++) {
        pushOut(point, limbs, k + 1)
        point.sub(from).setLength(length).add(from)
      }
      goal.push(point)
    })
    return { goal, limbs }
  }

  /** 布の面の向き。縦は節の向き、横はとなりの列の向き */
  private faceOf(c: number, k: number, at: (column: number, node: number) => Vector3): Quaternion {
    const count = this.columns.length
    const before = (c + count - 1) % count
    const after = (c + 1) % count
    const y = at(c, k + 1)
      .clone()
      .sub(at(c, k))
      .normalize()
    const x = at(after, k)
      .clone()
      .add(at(after, k + 1))
      .sub(at(before, k))
      .sub(at(before, k + 1))
    x.addScaledVector(y, -x.dot(y)).normalize()
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y))
    )
  }

  /** 布の位置を、骨に付ける */
  private place(hips: { at: Vector3; turn: Quaternion }) {
    this.columns.forEach(({ bones, faces }, c) => {
      let parent = hips
      bones.forEach((bone, k) => {
        const at = this.cloths[c].points[k]
        const turn = this.faceOf(c, k, (i, j) => this.cloths[i].points[j]).multiply(faces[k])
        const inside = parent.turn.clone().invert()
        bone.position.copy(at).sub(parent.at).applyQuaternion(inside)
        bone.quaternion.copy(inside.multiply(turn))
        parent = { at, turn }
      })
    })
  }
}

/** 行き先の形に、止まった布 */
const settle = (goal: readonly Vector3[]): Cloth => ({
  points: goal.map((point) => point.clone()),
  chased: goal.map((point) => point.clone()),
  speeds: goal.map(() => new Vector3()),
  pushed: goal.map(() => new Vector3()),
  ways: goal.map((point, i) =>
    i > 0
      ? point
          .clone()
          .sub(goal[i - 1])
          .normalize()
      : new Vector3()
  )
})

/** 行き先へ、上の節から順に遅れて寄る。すそほど遅い。腰の移動は、7 割まで一緒に動く */
function chase(
  { points, chased, speeds, pushed, ways }: Cloth,
  { lengths }: Column,
  goal: readonly Vector3[],
  limbs: readonly Limb[],
  dt: number
) {
  const count = Math.max(1, Math.ceil(dt * 120 - 1e-6))
  const h = dt / count
  const from = points[0].clone()
  const carried = goal[0]
    .clone()
    .sub(from)
    .multiplyScalar(0.7 / count)
  for (let n = 1; n <= count; n++) {
    points[0].lerpVectors(from, goal[0], n / count)
    for (let i = 1; i < goal.length; i++) {
      const stiffness = 420 / (1 + 0.5 * i)
      const at = chased[i].add(carried)
      speeds[i]
        .addScaledVector(goal[i].clone().sub(at), stiffness * h)
        .multiplyScalar(Math.exp(-1.5 * Math.sqrt(stiffness) * h))
      at.addScaledVector(speeds[i], h)
      // 脚への食い込みを戻す分も、なめらかに足す
      const outside = at.clone()
      pushOut(outside, limbs, i)
      pushed[i].lerp(outside.sub(at), 1 - Math.exp(-h / 0.035))
      const way = at
        .clone()
        .add(pushed[i])
        .sub(points[i - 1])
        .addScaledVector(ways[i], lengths[i - 1] * 0.4)
        .normalize()
      if (ways[i].angleTo(way) > FASTEST * h) {
        const axis = new Vector3().crossVectors(ways[i], way)
        if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0)
        way.copy(ways[i]).applyAxisAngle(axis.normalize(), FASTEST * h)
      }
      ways[i].copy(way)
      points[i]
        .copy(way)
        .multiplyScalar(lengths[i - 1])
        .add(points[i - 1])
    }
  }
}
