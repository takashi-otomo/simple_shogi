export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 一次遅れ。tau 秒で、目標までの約 63% を進む */
export const lag = (now: number, goal: number, dt: number, tau: number) =>
  now + (goal - now) * (1 - Math.exp(-dt / tau))

/** 指数分布の乱数。まばたきなど、間隔がそろわない動きに使う */
export const randomInterval = (mean: number) => -Math.log(1 - Math.random()) * mean

/** 1 次元のパーリンノイズ（およそ -1〜1）。くり返しの見えない、ゆっくりした揺れ */
export function makeNoise(): (x: number) => number {
  const slopes = Array.from({ length: 256 }, () => Math.random() * 2 - 1)
  return (x) => {
    const i = Math.floor(x)
    const f = x - i
    const ease = f * f * f * (f * (f * 6 - 15) + 10)
    return lerp(slopes[i & 255] * f, slopes[(i + 1) & 255] * (f - 1), ease) * 2
  }
}

/** ばね。行き過ぎて戻る動きと、遅れて付いてくる動きに使う */
export class Spring {
  x = 0
  v = 0

  constructor(
    private readonly stiffness: number,
    private readonly damping: number
  ) {}

  step(goal: number, dt: number): number {
    // コマが飛んでも発散しないよう、細かく分けて進める
    const count = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / count
    for (let i = 0; i < count; i++) {
      this.v += (this.stiffness * (goal - this.x) - this.damping * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}
