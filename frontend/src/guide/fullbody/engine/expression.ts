import { lag, randomInterval } from '../../helper/motion'
import { visemes, type MouthShape, type Viseme } from '../../helper/visemes'
import { MOUTHS, type Mouth } from './types'

/** まばたき。間隔は指数分布。閉じるのは速く、開くのはゆっくり */
export class Blink {
  /** まぶたの閉じ具合（0〜1） */
  lid = 0
  private time = -1
  private until = randomInterval(2.5) + 0.8

  /** 見る先を大きく変えるときに、はさむ */
  trigger() {
    if (this.time < 0) this.time = 0
  }

  step(dt: number) {
    if (this.time >= 0) {
      this.time += dt
      if (this.time > 0.24) {
        this.time = -1
        // ときどき、続けて 2 回まばたきする
        this.until = Math.random() < 0.15 ? 0.12 : 0.7 + randomInterval(3.2)
      }
    } else {
      this.until -= dt
      if (this.until <= 0) this.time = 0
    }
    const t = this.time
    this.lid = t < 0 ? 0 : t < 0.07 ? t / 0.07 : t < 0.1 ? 1 : 1 - (t - 0.1) / 0.14
  }
}

/** 笑顔の気持ちの置き場所（快さ・興奮。ふつうの顔が原点） */
const JOY = [0.8, 0.5]

/** 笑顔。気持ちの点が原点と笑顔の間を動き、近いほど濃くなる */
export class Smile {
  /** 笑顔の濃さ（0〜1） */
  level = 0
  private x = 0
  private y = 0
  private vx = 0
  private vy = 0
  private smiling = false
  /** いちばん濃い所に、とどまった秒数 */
  private held = 0

  step(dt: number, wanted: boolean) {
    // いちばん濃い所で 0.5 秒止めてから戻す
    const smiling = wanted || (this.smiling && this.held < 0.5)
    this.smiling = smiling
    if (!smiling && this.x > 0 && this.level > 0.03) {
      // 約 2 秒かけて消す
      const ratio = 1 - Math.exp(-dt / 1.05)
      this.x -= this.x * ratio
      this.y -= this.y * ratio
      this.vx = this.vy = 0
    } else this.approach(dt, smiling ? JOY : [0, 0])
    const closeness = ([x, y]: number[]) =>
      Math.exp(-((this.x - x) ** 2 + (this.y - y) ** 2) / 0.18)
    const joy = closeness(JOY)
    this.level = joy / (joy + closeness([0, 0]))
    this.held = this.level > 0.9 ? this.held + dt : smiling ? this.held : 0
  }

  /** 行き過ぎないばね（臨界減衰） */
  private approach(dt: number, [x, y]: number[]) {
    const w = 14
    const count = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / count
    for (let i = 0; i < count; i++) {
      this.vx += (w * w * (x - this.x) - 2 * w * this.vx) * h
      this.x += this.vx * h
      this.vy += (w * w * (y - this.y) - 2 * w * this.vy) * h
      this.y += this.vy * h
    }
  }
}

/** 描いた口の濃さ。速く開いて、ゆっくり閉じる。閉じた口は、元の絵のまま */
export class Lips {
  readonly levels: Record<Mouth, number> = { a: 0, i: 0, u: 0, e: 0, o: 0, joy: 0 }
  /** 0.1 秒前の、笑った口の濃さ。笑い始めは、片方の口の端が先に上がる */
  joyBefore = 0
  private queue: Viseme[] = []
  private sound: Viseme | null = null
  private left = 0
  private clock = 0
  private past: { at: number; joy: number }[] = [{ at: 0, joy: 0 }]

  get speaking() {
    return this.queue.length > 0 || this.left > 0
  }

  speak(yomi: string, rate: number) {
    this.queue = visemes(yomi).map((v) => ({ ...v, seconds: v.seconds * rate }))
    this.left = 0
  }

  hush() {
    this.queue = []
    this.sound = null
    this.left = 0
  }

  step(dt: number, smiling: boolean) {
    this.left -= dt
    while (this.left <= 0 && this.queue.length > 0) {
      this.sound = this.queue.shift()!
      this.left += this.sound.seconds
    }
    const shape: MouthShape = (this.speaking && this.sound?.shape) || 'n'
    const open = shape === 'n' ? null : shape
    const wanted = smiling && (!this.speaking || open === 'a') ? 'joy' : open
    // 唇を閉じきる音（ま・ば・ぱ行）は、速く閉じる
    const closing = this.speaking && this.sound?.lipsShut ? 0.016 : 0.06
    for (const mouth of MOUTHS) {
      const on = mouth === wanted
      this.levels[mouth] = lag(this.levels[mouth], on ? 1 : 0, dt, on ? 0.03 : closing)
    }
    this.clock += dt
    this.past.push({ at: this.clock, joy: this.levels.joy })
    while (this.past.length > 1 && this.past[1].at <= this.clock - 0.1) this.past.shift()
    this.joyBefore = this.past[0].joy
  }
}
