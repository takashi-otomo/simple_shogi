import { multiply, RAD, rotateAround, transform, translate, type Affine } from './geometry'
import type { Bone, Channel, Channels, Figure, Side } from './types'

/** 骨ごとの変換を、親から順に決める */
export class Skeleton {
  readonly matrices: Affine[]
  /** 立ち姿での、腕の開き（体の縦の線から。度） */
  readonly armAngle: Readonly<Record<Side, number>>
  private readonly indexes: ReadonlyMap<string, number>

  constructor(private readonly figure: Figure) {
    this.matrices = figure.bones.map(() => translate(0, 0))
    this.indexes = new Map(figure.bones.map(({ id }, i) => [id, i]))
    this.armAngle = { L: this.openingOf('L'), R: this.openingOf('R') }
  }

  matrixOf = (id: string): Affine => this.matrices[this.indexes.get(id)!]

  /** 絵の腕を、立ち姿へ戻す角度（度） */
  armPose = (side: Side): number => this.figure.pose[`arm${side}U`] ?? 0

  private openingOf(side: Side): number {
    const { a, b, pivot = a } = this.figure.bones[this.indexes.get(`arm${side}.upper`)!]
    return Math.atan2(Math.abs(b[0] - pivot[0]), b[1] - pivot[1]) / RAD + this.armPose(side)
  }

  solve(channels: Channels) {
    const { pose, bones } = this.figure
    const mixed = (mix: Bone['rot'], unit: number) =>
      (mix ?? []).reduce(
        (sum, [channel, ratio]: readonly [Channel, number]) =>
          sum + ((channels[channel] ?? 0) + (pose[channel] ?? 0) * unit) * ratio,
        0
      )
    bones.forEach((bone, i) => {
      if (bone.aim) return
      const local = multiply(
        translate(mixed(bone.tx, 1), mixed(bone.ty, 1)),
        rotateAround(bone.pivot ?? bone.a, mixed(bone.rot, RAD))
      )
      this.matrices[i] = bone.parent ? multiply(this.matrixOf(bone.parent), local) : local
    })
    bones.forEach((bone, i) => {
      if (bone.aim) this.matrices[i] = this.reach(bone, bone.aim)
    })
  }

  /** 足は地面に置いたまま、腰の位置に合わせて、脚の向きと長さを変える */
  private reach({ a, b, parent }: Bone, aim: string): Affine {
    const hip = transform(this.matrixOf(parent!), a)
    const foot = transform(this.matrixOf(aim), b)
    const drawn = Math.atan2(b[1] - a[1], b[0] - a[0])
    const angle = Math.atan2(foot[1] - hip[1], foot[0] - hip[0])
    const stretch =
      Math.hypot(foot[0] - hip[0], foot[1] - hip[1]) / Math.hypot(b[0] - a[0], b[1] - a[1])
    // 軸にそろえ、軸の向きだけ伸び縮みさせ、新しい向きへ回す
    return [
      translate(...hip),
      rotateAround([0, 0], angle),
      [stretch, 0, 0, 1, 0, 0] as const,
      rotateAround([0, 0], -drawn),
      translate(-a[0], -a[1])
    ].reduce(multiply)
  }
}
