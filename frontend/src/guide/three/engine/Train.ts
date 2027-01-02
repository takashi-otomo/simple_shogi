import { Quaternion, Vector3, type Bone } from 'three'
import { makeNoise } from '../../helper/motion'
import { yawOf, type Skeleton } from './Skeleton'

/** 脚の太さ（m） */
const THICK = { thigh: 0.105, shin: 0.085 }
/** これより間があいたら、揺れをやめて、垂れた形から始める（秒） */
const SKIP = 0.09

interface Column {
  readonly bones: readonly Bone[]
  /** 休めの姿勢での、節の位置。最後は、すその先 */
  readonly rest: readonly Vector3[]
  readonly out: Vector3
  readonly lengths: readonly number[]
  readonly speeds: readonly Vector3[]
  points: Vector3[] | null
}

/** 腰の後ろに垂れる、長い布（J_train<列>_<節>）。腰に遅れて揺れ、脚を突き抜けない */
export class Train {
  private readonly columns: readonly Column[]
  private readonly noise = [makeNoise(), makeNoise()]

  constructor(private readonly skeleton: Skeleton) {
    const chains = new Map<string, Bone[]>()
    for (const name of skeleton.names) {
      const found = /^J_train(\d+)_(\d+)$/.exec(name)
      if (!found) continue
      const chain = chains.get(found[1]) ?? []
      chain[Number(found[2]) - 1] = skeleton.get(name)
      chains.set(found[1], chain)
    }
    const hip = skeleton.restPoint(skeleton.get('hips'))
    this.columns = [...chains.values()].map((bones) => {
      const rest = bones.map((bone) => skeleton.restPoint(bone))
      rest.push(rest.at(-1)!.clone().multiplyScalar(2).sub(rest.at(-2)!))
      return {
        bones,
        rest,
        out: rest.at(-1)!.clone().sub(hip).setY(0).normalize(),
        lengths: rest.slice(1).map((point, i) => point.distanceTo(rest[i])),
        speeds: rest.map(() => new Vector3()),
        points: null
      }
    })
  }

  restart() {
    for (const column of this.columns) column.points = null
  }

  step(dt: number) {
    const { columns, skeleton } = this
    if (columns.length === 0) return
    const hip = skeleton.get('hips')
    const hips = skeleton.poseOf(hip)
    const yaw = yawOf(hips.turn)
    const legs = (['left', 'right'] as const).flatMap((side) => {
      const [top, knee, ankle] = ['UpperLeg', 'LowerLeg', 'Foot'].map(
        (joint) => skeleton.poseOf(skeleton.get(side + joint)).at
      )
      return [
        { from: top, to: knee, thick: THICK.thigh },
        { from: knee, to: ankle, thick: THICK.shin }
      ]
    })
    for (const column of columns) {
      const root = column.rest[0]
        .clone()
        .sub(skeleton.placeOf(hip))
        .applyQuaternion(hips.turn)
        .add(hips.at)
      // 垂れた形。横を向いた分だけ回す
      const goal = column.rest.map((point) =>
        point.clone().sub(column.rest[0]).applyQuaternion(yaw).add(root)
      )
      if (!column.points || dt > SKIP) {
        column.points = goal
        for (const speed of column.speeds) speed.set(0, 0, 0)
      } else if (dt > 0) this.chase(column, column.points, goal, legs, yaw, dt)
      this.place(column, column.points, hips.turn)
    }
  }

  /** 立ち止まっている間の、小さな揺れ。先ほど遅れる */
  flutter(time: number) {
    for (const [i, { bones }] of this.columns.entries())
      bones.forEach((bone, k) => {
        const late = (k + 1) * 0.35
        this.skeleton.turn(
          bone.name,
          this.noise[0](time * 0.4 + i * 9 - late) * 0.016,
          0,
          this.noise[1](time * 0.37 + i * 5 - late) * 0.014
        )
      })
  }

  private chase(
    { out, lengths, speeds }: Column,
    points: Vector3[],
    goal: readonly Vector3[],
    legs: readonly { from: Vector3; to: Vector3; thick: number }[],
    yaw: Quaternion,
    dt: number
  ) {
    const outward = out.clone().applyQuaternion(yaw)
    const push = (point: Vector3) => {
      for (const { from, to, thick } of legs) {
        const along = to.clone().sub(from)
        const t = Math.min(1, Math.max(0, point.clone().sub(from).dot(along) / along.lengthSq()))
        const offset = point.clone().sub(from).addScaledVector(along, -t)
        const distance = offset.length()
        if (distance >= thick) continue
        const natural = distance > 1e-4 && offset.dot(outward) > 0
        point.addScaledVector(natural ? offset.divideScalar(distance) : outward, thick - distance)
      }
    }
    const count = Math.max(1, Math.ceil(dt * 120))
    const h = dt / count
    const from = points[0].clone()
    for (let n = 1; n <= count; n++) {
      const before = points.map((point) => point.clone())
      points[0].lerpVectors(from, goal[0], n / count)
      for (let i = 1; i < points.length; i++) {
        const stiffness = 90 / i
        speeds[i]
          .addScaledVector(goal[i].clone().sub(points[i]), stiffness * h)
          .multiplyScalar(Math.exp(-1.1 * Math.sqrt(stiffness) * h))
        points[i].addScaledVector(speeds[i], h)
      }
      for (let pass = 0; pass < 4; pass++)
        for (let i = 1; i < points.length; i++) {
          points[i]
            .sub(points[i - 1])
            .setLength(lengths[i - 1])
            .add(points[i - 1])
          push(points[i])
        }
      for (let i = 1; i < points.length; i++)
        speeds[i].copy(points[i]).sub(before[i]).divideScalar(h).clampLength(0, 6)
    }
  }

  private place({ bones, rest }: Column, points: readonly Vector3[], hips: Quaternion) {
    let parent = hips
    bones.forEach((bone, k) => {
      const way = (line: readonly Vector3[]) => line[k + 1].clone().sub(line[k]).normalize()
      const turn = new Quaternion()
        .setFromUnitVectors(way(rest).applyQuaternion(parent), way(points))
        .multiply(parent)
      bone.quaternion.copy(parent.clone().invert().multiply(turn))
      parent = turn
    })
  }
}
