import { Matrix4, Quaternion, Vector3 } from 'three'
import { RAD, smoothstep } from '../../fullbody/engine/geometry'
import { GRAVITY } from '../../fullbody/engine/sway/SwayModel'
import { armTurns, SIDES } from './arms'
import { MOVES, type Move, type MoveName, type Posture, type Triple } from './gestures'
import { Postures } from './postures'
import { turnBy, type Skeleton } from './Skeleton'

/** 腰 → 背 → 頭 → 腕の順に、少しずつ遅らせる（秒） */
const LATE = { spine: 0.03, head: 0.06, upperArm: 0.05, foreArm: 0.08 }
/** 背と頭の曲がりを、骨に分ける割合 */
export const SPINE = { spine: 0.3, chest: 0.35, upperChest: 0.35 }
export const NECK = { neck: 0.4, head: 0.6 }
const FORWARD = new Vector3(0, 0, 1)

const degrees = ([x, y, z]: Triple, share = 1) =>
  turnBy(x * RAD * share, y * RAD * share, z * RAD * share)

/** 骨の線 along と、関節の軸 axis から、向きを決める */
function basis(along: Vector3, axis: Vector3): Quaternion {
  const y = along.clone().normalize()
  const x = axis.clone().addScaledVector(y, -axis.dot(y)).normalize()
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y))
  )
}

/** 2 本の骨で、from から to へ届かせる。関節は pole の側へ出る */
function reach(from: Vector3, to: Vector3, [first, second]: [number, number], pole: Vector3) {
  const along = to.clone().sub(from)
  const longest = (first + second) * 0.998
  const shortest = Math.abs(first - second) * 1.05 + 1e-4
  const length = Math.max(shortest, Math.min(longest, along.length()))
  along.normalize()
  const side = pole.clone().addScaledVector(along, -pole.dot(along)).normalize()
  const cos = (first * first + length * length - second * second) / (2 * first * length)
  const joint = along
    .clone()
    .multiplyScalar(cos * first)
    .addScaledVector(side, Math.sqrt(Math.max(0, 1 - cos * cos)) * first)
  return {
    upper: joint.clone().normalize(),
    lower: along.clone().multiplyScalar(length).sub(joint).normalize(),
    axis: new Vector3().crossVectors(along, side).normalize()
  }
}

/** 足も使う動きを、その人の骨の長さに合わせて付ける */
export class Mover {
  private readonly postures = new Map<MoveName, Postures>()
  /** 脚の長さ（m） */
  private readonly leg: number

  constructor(private readonly skeleton: Skeleton) {
    const height = (name: string) => skeleton.restPoint(skeleton.get(name)).y
    this.leg = height('hips') - height('leftFoot')
  }

  secondsOf(name: MoveName): number {
    return this.posturesOf(name).seconds
  }

  /** 跳んでいる高さ（m） */
  airOf(name: MoveName, seconds: number): number {
    const { hops = [] }: Move = MOVES[name]
    for (const [start, speed] of hops) {
      const t = seconds - start
      if (t > 0 && t < (2 * speed) / GRAVITY) return speed * t - (GRAVITY / 2) * t * t
    }
    return 0
  }

  /** いまの姿勢に、動きを weight（0〜1）の強さで混ぜる */
  apply(name: MoveName, seconds: number, weight: number) {
    const { skeleton } = this
    const postures = this.posturesOf(name)
    const late = (by: number) => postures.at(seconds - by)
    const turns = new Map<string, Quaternion>()
    const air = this.airOf(name, seconds)
    const shift = this.poseTrunk(turns, late, air)
    this.poseLegs(turns, late(0), shift, air)
    this.poseArms(turns, late)
    for (const [bone, turn] of turns) skeleton.find(bone)?.quaternion.slerp(turn, weight)
    skeleton.get('hips').position.addScaledVector(shift, weight)
  }

  private posturesOf(name: MoveName): Postures {
    const kept = this.postures.get(name)
    if (kept) return kept
    const made = new Postures(MOVES[name])
    this.postures.set(name, made)
    return made
  }

  /** 腰の動いた分を返す */
  private poseTrunk(
    turns: Map<string, Quaternion>,
    late: (by: number) => Posture,
    air: number
  ): Vector3 {
    const { hip, hipTurn } = late(0)
    turns.set('hips', degrees(hipTurn))
    const { spine } = late(LATE.spine)
    for (const [bone, share] of Object.entries(SPINE)) turns.set(bone, degrees(spine, share))
    const { head } = late(LATE.head)
    for (const [bone, share] of Object.entries(NECK)) turns.set(bone, degrees(head, share))
    const shift = new Vector3(...hip).multiplyScalar(this.leg)
    shift.y += air
    return shift
  }

  /** 足の場所から、ひざの曲がりを決める。つま先を床に残して、かかとを上げる */
  private poseLegs(
    turns: Map<string, Quaternion>,
    { hipTurn, foot, heel, open }: Posture,
    shift: Vector3,
    air: number
  ) {
    const { skeleton } = this
    const hips = skeleton.get('hips')
    const hipsTurn = degrees(hipTurn)
    const hipsAt = skeleton.placeOf(hips).clone().add(shift)
    const facing = degrees([0, hipTurn[1], 0])
    const raised = turnBy(heel * RAD)
    const lifted = smoothstep(0, 0.26, foot[1] * this.leg + air)
    for (const { side, sign } of SIDES) {
      const [upper, lower, ankle, toes] = ['UpperLeg', 'LowerLeg', 'Foot', 'Toes'].map((name) =>
        skeleton.get(side + name)
      )
      const thigh = skeleton.placeOf(lower)
      const shin = skeleton.placeOf(ankle)
      const ball = skeleton.restPoint(toes)
      const goal = skeleton.restPoint(ankle).sub(ball).applyQuaternion(raised).add(ball)
      goal.addScaledVector(new Vector3(sign * foot[0], foot[1], foot[2]), this.leg)
      goal.y += air
      const from = skeleton.placeOf(upper).clone().applyQuaternion(hipsTurn).add(hipsAt)
      // ひざは前と上へ出す。前だけにすると、深く曲げたときに下へ折れる
      const pole = new Vector3(sign * Math.sin(open * RAD), 1.2, Math.cos(open * RAD))
      const bent = reach(from, goal, [thigh.length(), shin.length()], pole.applyQuaternion(facing))
      const turnFrom = (rest: Vector3, along: Vector3) =>
        basis(along, bent.axis).multiply(
          basis(rest, new Vector3().crossVectors(rest, FORWARD)).invert()
        )
      const upperTurn = turnFrom(thigh, bent.upper)
      const lowerTurn = turnFrom(shin, bent.lower)
      const toesTurn = raised.clone().slerp(new Quaternion(), 1 - 0.7 * lifted)
      turns.set(side + 'UpperLeg', hipsTurn.clone().invert().multiply(upperTurn))
      turns.set(side + 'LowerLeg', upperTurn.clone().invert().multiply(lowerTurn))
      turns.set(side + 'Foot', lowerTurn.clone().invert().multiply(raised))
      turns.set(side + 'Toes', raised.clone().invert().multiply(toesTurn))
    }
  }

  private poseArms(turns: Map<string, Quaternion>, late: (by: number) => Posture) {
    const chest = ['hips', ...Object.keys(SPINE)].reduce(
      (turn, bone) => turn.multiply(turns.get(bone)!),
      new Quaternion()
    )
    for (const each of SIDES) {
      const { upper } = late(LATE.upperArm)[each.side]
      const arm = { ...late(LATE.foreArm)[each.side], upper }
      for (const [bone, turn] of armTurns(this.skeleton, chest, each, arm)) turns.set(bone, turn)
    }
  }
}
