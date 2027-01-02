import { Quaternion, Vector3 } from 'three'
import { clamp, lag, Spring } from '../../helper/motion'
import { SIDES } from './arms'
import { yawOf, type Skeleton } from './Skeleton'

/** 付け根から毛先へ、順に遅れて追う、ばねの列 */
class Chain {
  private readonly springs = Array.from(
    { length: 4 },
    (_, i) => new Spring(70 * 0.55 ** i, 9 * Math.sqrt(0.55) ** i * (i ? 0.85 : 1))
  )

  /** 節ごとの、親の節からの傾き */
  step(goal: number, dt: number): number[] {
    let from = goal
    return this.springs.map((spring) => {
      const before = from
      from = spring.step(before, dt)
      return 0.35 * Math.tanh(((from - before) * 0.8) / 0.35)
    })
  }
}

/** 束ごとの、横（z）と前後（x）の揺れ */
class Lock {
  private readonly x = new Chain()
  private readonly z = new Chain()

  step(goalZ: number, goalX: number, dt: number) {
    return { z: this.z.step(goalZ, dt), x: this.x.step(goalX, dt) }
  }
}

const SIDE_KEYS = { left: 'L', right: 'R' } as const
/** 傾きを打ち消して、真下へ垂らす強さ */
const HANG = 0.88
const X = new Vector3(1, 0, 0)

/** 髪と、頭の飾り。頭の傾き・動く速さ・回る速さに遅れて付き、傾いても下へ垂れる */
export class Hair {
  private readonly locks = {
    left: { front: new Lock(), back: new Lock() },
    right: { front: new Lock(), back: new Lock() }
  }
  private before: { at: Vector3; yaw: number } | null = null
  private sideways = 0
  private forward = 0
  private spin = 0

  constructor(private readonly skeleton: Skeleton) {}

  step(dt: number) {
    if (dt > 0) this.swing(dt)
    this.hang()
  }

  private swing(dt: number) {
    const { skeleton } = this
    const { at, turn } = skeleton.poseOf(skeleton.get('head'))
    const front = new Vector3(0, 0, 1).applyQuaternion(turn)
    const yaw = Math.atan2(front.x, front.z)
    // 顔の向いている側を前として、傾きと速さを測る
    const facing = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -yaw)
    const up = new Vector3(0, 1, 0).applyQuaternion(turn).applyQuaternion(facing)
    const speed = new Vector3()
    let spin = 0
    if (this.before) {
      speed.copy(at).sub(this.before.at).divideScalar(dt).applyQuaternion(facing)
      const turned = yaw - this.before.yaw
      spin = Math.atan2(Math.sin(turned), Math.cos(turned)) / dt
    }
    this.before = { at, yaw }
    this.sideways = lag(this.sideways, speed.x, dt, 0.03)
    this.forward = lag(this.forward, speed.z, dt, 0.03)
    this.spin = lag(this.spin, spin, dt, 0.03)
    const roll = Math.atan2(-up.x, up.y)
    const nod = Math.atan2(up.z, up.y)
    for (const { side, sign } of SIDES) {
      const { front: frontLock, back: backLock } = this.locks[side]
      const key = SIDE_KEYS[side]
      const near = frontLock.step(
        roll + 0.35 * this.sideways,
        nod - 0.35 * (this.forward - this.spin * sign * 0.1),
        dt
      )
      const far = backLock.step(
        roll + 0.35 * (this.sideways - this.spin * 0.1),
        nod - 0.35 * (this.forward - this.spin * sign * 0.06),
        dt
      )
      for (let i = 0; i < 4; i++) {
        skeleton.turn(`J_hair_${key}${i + 1}`, near.x[i], 0, near.z[i])
        skeleton.turn(`J_back_${key}${i + 1}`, far.x[i], 0, far.z[i] * 0.8)
        if (i > 0) skeleton.turn(`J_horn_${key}${i + 1}`, near.x[i] * 0.5, 0, near.z[i] * 0.6)
      }
    }
  }

  /** 頭の傾きのうち、横を向く分は付いていき、残りを、付け根の 2 つの節で打ち消す */
  private hang() {
    const { skeleton } = this
    const { turn } = skeleton.poseOf(skeleton.get('head'))
    const chest = skeleton.poseOf(skeleton.get('upperChest')).turn
    const yaw = yawOf(turn)
    const upright = turn.clone().invert().multiply(yaw)
    const front = new Vector3(0, 0, 1).applyQuaternion(yaw.clone().invert().multiply(turn))
    const raised = Math.max(0, front.y)
    const bowed = Math.max(0, -front.y)
    const roll = new Vector3(0, 1, 0).applyQuaternion(turn).x
    // 前に倒れたときの後ろ髪は、胴を通り抜けないよう、背中に沿わせる
    const lean = Math.max(0, -new Vector3(0, 0, 1).applyQuaternion(chest).y)
    const lying = clamp(lean / 0.3, 0, 1)
    const alongBack = turn.clone().invert().multiply(yaw.clone().slerp(chest, lying))
    const part = (to: Quaternion, share: number) => new Quaternion().slerp(to, share)
    for (const { side, sign } of SIDES) {
      const key = SIDE_KEYS[side]
      // 前の髪は、胸と肩に当たる分だけ前へ逃がす。後ろの髪は、背中から離す
      const locks = [
        {
          name: 'hair',
          to: upright,
          shares: [0.62, 0.38],
          away: -(raised * 0.55 + bowed * 0.1 + Math.max(0, sign * roll) * 0.62)
        },
        { name: 'back', to: alongBack, shares: [0.55, 0.45], away: bowed * 0.15 * (1 - lying) }
      ]
      for (const { name, to, shares, away } of locks) {
        const root = skeleton.find(`J_${name}_${key}1`)
        const next = skeleton.find(`J_${name}_${key}2`)
        if (!root || !next) continue
        root.quaternion
          .multiply(part(to, HANG * shares[0]))
          .multiply(new Quaternion().setFromAxisAngle(X, away))
        next.quaternion.multiply(part(to, HANG * shares[1]))
      }
      skeleton.find(`J_horn_${key}4`)?.quaternion.multiply(part(upright, HANG))
    }
  }
}
