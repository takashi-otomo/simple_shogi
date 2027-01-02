import { lag, randomInterval } from '../../helper/motion'
import type { Point } from './types'

/** 離れた所へ目を跳ばす時間（秒） */
const SACCADE = 0.06
/** 考えている間に見る、斜め上 */
const AWAY: Point = [0.6, -0.7]

/** 目と頭の向き（-1〜1）。目が先に動き、頭は遅れて追う */
export class Gaze {
  eye: Point = [0, 0]
  head: Point = [0, 0]
  /** 近い物を見ている度合い（寄り目） */
  near = 0
  /** 見つめている間の、瞳の小さな跳ね */
  fix: Point = [0, 0]
  private leap: { from: Point; time: number } | null = null
  private glance: { to: Point; left: number } = { to: [0, 0], left: 1 }
  private untilFix = 1
  private awayFor = 0

  /** しばらく、斜め上を見る */
  lookAway(seconds: number) {
    this.awayFor = seconds
  }

  /** target は、見る先への向き。大きく見る先を変えたら true を返す */
  step(dt: number, target: Point | null): boolean {
    const goal = target ?? (this.awayFor > 0 ? AWAY : this.wander(dt))
    this.awayFor = Math.max(0, this.awayFor - dt)
    this.near = lag(this.near, target ? 1 - Math.hypot(...target) : 0, dt, 0.12)
    const turned = this.moveEye(dt, goal)
    this.untilFix -= dt
    if (this.untilFix <= 0) {
      const angle = Math.random() * 6.283
      this.fix = [Math.cos(angle), Math.sin(angle) * 0.6]
      this.untilFix = 0.7 + Math.random() * 0.6
    }
    this.head = [
      lag(this.head[0], goal[0] * 0.8, dt, 0.32),
      lag(this.head[1], goal[1] * 0.8, dt, 0.32)
    ]
    return turned
  }

  /** 何もないときも、ときどき目を小さく動かす */
  private wander(dt: number): Point {
    this.glance.left -= dt
    if (this.glance.left <= 0) {
      const ahead = Math.random() < 0.6
      this.glance = {
        to: ahead ? [0, 0] : [(Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.3],
        left: 0.7 + randomInterval(1.8)
      }
    }
    return this.glance.to
  }

  /** 離れた所へは跳び、動いている物は同じ速さで追う */
  private moveEye(dt: number, goal: Point): boolean {
    const distance = Math.hypot(goal[0] - this.eye[0], goal[1] - this.eye[1])
    if (this.leap) {
      const { from } = this.leap
      this.leap.time += dt
      const u = Math.min(1, this.leap.time / SACCADE)
      const s = u * u * (3 - 2 * u)
      this.eye = [from[0] + (goal[0] - from[0]) * s, from[1] + (goal[1] - from[1]) * s]
      if (u >= 1) this.leap = null
    } else if (distance > 0.12) {
      this.leap = { from: this.eye, time: 0 }
      return distance > 0.7
    } else this.eye = goal
    return false
  }
}
