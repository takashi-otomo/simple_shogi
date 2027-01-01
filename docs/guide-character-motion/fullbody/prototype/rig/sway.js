/* 胸のやわらかい部分の揺れ。NatuPy の式と係数を、そのまま JS に移したもの。
   NatuPy: https://github.com/mino-minomushi/NatuPy （MIT License, Copyright (c) 2026 るー (@ru__ru__ru__ru)）。移した版: 1a670c32
   胸郭（胸の骨）の動きを入れると、胸の表面 19 点の、立って止まっているときからのずれが返る。
   単位は m・秒・ラジアン。座標は胸郭に固定: x=体の左, y=上, z=前。式の説明は NatuPy の docs/MODEL.md。
   元の実装と同じく、大人の体だけが対象（adult: true を渡さないと作れない）。
   移していないもの: 400 mL・ブラだけにある追加の項（readout400）。その係数を渡すと止まる */
const SWAY_G = 9.80665, SWAY_MAX_STEP = 0.002, SWAY_REFERENCE_ML = 743.54
const SWAY_POINTS = ['T1', 'T2', 'U1', 'U2', 'U3', 'U4', 'U5', 'M1', 'M2', 'M3', 'M4', 'M5', 'N1', 'N2', 'N3', 'N4', 'N5', 'B2', 'B3']
const SWAY_REST = [0, -SWAY_G, 0, 0, 0, 0, 0, 0, 0]   // 立って止まっているときの入力
const swDot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }
const swCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const swSat = (x) => x / Math.sqrt(1 + x * x)                            // なめらかな頭打ち: 小さい x はそのまま、大きい x は ±1
const swHinge = (x, w) => 0.5 * (x + Math.sqrt(x * x + w * w))           // なめらかな max(x, 0)。角の幅が w
const swHingeSlope = (x, w) => 0.5 * (1 + x / Math.sqrt(x * x + w * w))
/** 一次遅れ。入力が dt の間に u0 から u1 へまっすぐ変わるときの、正確な値 */
const swLag = (y, u0, u1, dt, tau) => { const q = dt / tau, e = Math.exp(-q), m = -Math.expm1(-q) / q; return y.map((a, i) => e * a + (m - e) * u0[i] + (1 - m) * u1[i]) }
/** 掃き出し法（m は正定値なので、行の入れ替えはしない）。引数を書き換える */
function swSolve(m, y) {
  const n = y.length
  for (let k = 0; k < n; k++) for (let j = k + 1; j < n; j++) { const q = m[j][k] / m[k][k]; for (let i = k; i < n; i++) m[j][i] -= q * m[k][i]; y[j] -= q * y[k] }
  const x = new Array(n).fill(0)
  for (let k = n - 1; k >= 0; k--) { let s = 0; for (let j = k + 1; j < n; j++) s += m[k][j] * x[j]; x[k] = (y[k] - s) / m[k][k] }
  return x
}

/** つながった 5 つの振動と、片側にだけ引く 12 本のひも（皮膚や布が張ること）。半陰的に進める */
class SwayDynamics {
  constructor(c) { this.c = c; this.z = [0, 0, 0, 0, 0]; this.v = [0, 0, 0, 0, 0]; this.tune(1, 1) }
  /** 組織とひもの硬さを softness で割り、減衰を damping 倍する */
  tune(softness, damping) {
    const c = this.c, k = 1 / Math.sqrt(softness)
    this.stiffness = c.stiffness.map((row) => row.map((x) => x / softness))
    this.damping = c.damping.map((row) => row.map((x) => x * damping))
    this.straps = c.straps.map((s) => [s.direction.map((x) => x * k), s.slack, s.damping * damping, swHinge(-s.slack, c.corner)])
  }
  step(dt, d0, d1, a0, a1) {
    const n = Math.max(1, Math.ceil(dt / SWAY_MAX_STEP - 1e-9))
    for (let i = 0; i < n; i++) { const q = (i + 0.5) / n; this.substep(dt / n, d0.map((a, k) => a + (d1[k] - a) * q), a0 + (a1 - a0) * q) }
  }
  substep(h, drive, arm) {
    const c = this.c, z = this.z, v = this.v, f = drive.slice(0, 3), w = drive.slice(3, 6), a = drive.slice(6, 9), D = [0, 1, 2, 3, 4], X = [0, 1, 2]
    // 動いている組織の中心にかかる力（質量あたり）。立って止まっていれば 0
    const r = X.map((i) => c.center[i] + D.reduce((s, k) => s + c.force[k][i] * z[k], 0)), rv = X.map((i) => D.reduce((s, k) => s + c.force[k][i] * v[k], 0))
    const euler = swCross(a, r), centrifugal = swCross(w, swCross(w, r)), coriolis = swCross(w, rv)
    const u = X.map((i) => f[i] - euler[i] - centrifugal[i] - 2 * coriolis[i]); u[1] += SWAY_G
    const ww = [w[0] * w[0], w[1] * w[1], w[2] * w[2], w[0] * w[1], w[1] * w[2], w[0] * w[2]]
    const g = D.map((k) => c.arm[k] * arm + swDot(c.spin_squared[k], ww) + X.reduce((s, i) => s + (c.force[k][i] * u[i] + c.spin[k][i] * a[i]), 0) - swDot(this.stiffness[k], z))
    const m = D.map((k) => D.map((j) => (k === j ? 1 : 0) + h * this.damping[k][j]))
    for (const [direction, slack, damping, preload] of this.straps) {
      const stretch = swDot(direction, z) - slack, tension = swHinge(stretch, c.corner) - preload, hd = h * damping * swHingeSlope(stretch, c.corner)
      for (const k of D) { g[k] -= direction[k] * tension; for (const j of D) m[k][j] += hd * direction[k] * direction[j] }
    }
    const size = Math.sqrt(swDot(z, z))
    if (size > c.stop.radius) for (const k of D) g[k] -= c.stop.stiffness * (size - c.stop.radius) / size * z[k]
    this.v = swSolve(m, D.map((k) => v[k] + h * g[k]))
    this.z = D.map((k) => z[k] + h * this.v[k])
  }
}

/** 49 個の入力の組み合わせを、3 つの一次遅れと、3 段の一次遅れに通す: 196 個の値 */
class SwayHistory {
  constructor() { this.last = null }
  static features(d, p) {
    const a = swSat(d[0] / 5), b = swSat((d[1] + SWAY_G) / 5), c = swSat(d[2] / 5)
    const [u, v, w] = d.slice(3, 6).map((t) => swSat(t / 2.5)), [x, y, z] = d.slice(6, 9).map((t) => swSat(t / 25))
    return [a, b, c, p, p * Math.abs(p), p * p, b * Math.abs(b), a * a, c * c, b * p, u, v, w, x, y, z,
      v * v, v * w, u * v, u * u, w * w, y * y, y * v, v * p, y * p, u * p, w * p,
      v * a, v * b, v * c, y * a, y * b, y * c, Math.abs(v) * v, Math.abs(y) * y, y * z, v * z, y * w, x * v,
      v * v * v, v * v * y, y * y * v, b * b, b * c, a * c, a * b, p * a, p * c, p * y * y]
  }
  step(dt, d, p) {
    const f = SwayHistory.features(d, p)
    if (!this.last) { this.single = [f, f, f]; this.triple = [f, f, f] }
    else {
      this.single = this.single.map((s, i) => swLag(s, this.last, f, dt, [0.018, 0.075, 0.24][i]))
      let before = this.last, now = f; const next = []
      for (const stage of this.triple) { const out = swLag(stage, before, now, dt, 0.030); before = stage; now = out; next.push(out) }
      this.triple = next
    }
    this.last = f
    return [...this.single[0], ...this.single[1], ...this.single[2], ...this.triple[2]]
  }
}

/** 400 mL・ブラだけにある追加の項（NatuPy の model.py の _Readout400Bra と同じ式）。
    1. 腕の振りと、ゆっくりした入力の分（激しい動きでは薄める） 2. おだやかな動きでは、縦の動きを元の式の定数倍に寄せる 3. 状態によって変わる分 */
class SwayExtra400 {
  constructor(c) { this.c = c; this.last = null }
  step(dt, d, p, z, v, xyz) {
    const c = this.c, M = c.memory, x = [p, d[0], d[1] + SWAY_G, d[2], d[6] * 0.1, d[7] * 0.1, d[8] * 0.1]
    const energy = swDot(x.slice(1), x.slice(1)) + M.arm_weight * p * p
    if (!this.last) { this.energy = energy; this.lags = [x, x, x] }
    else { const [lx, le] = this.last; this.energy = swLag([this.energy], [le], [energy], dt, 0.13)[0]; this.lags = this.lags.map((s, i) => swLag(s, lx, x, dt, M.tau[i])) }
    this.last = [x, energy]
    const q = this.energy, [a, b, e] = this.lags, slow = (k) => [a, b].flatMap((s) => s.slice(1).map((u) => k * u))
    const gate = 1 / (1 + Math.max(0, q) / M.level ** 2), arm = [a[0], b[0], e[0], p - a[0]]
    let f = [...arm, ...this.lags.map((s) => s[0] * Math.abs(s[0])), ...this.lags.map((s) => s[0] ** 2), ...arm.map((u) => gate * u), ...slow(gate * 0.1)]
    let out = xyz.map((u, i) => u + 0.001 * swDot(f, c.memory_weights[i]))
    const weight = 1 / (1 + (Math.max(0, q) / c.vertical_level ** 2) ** 2)
    c.vertical.forEach((slope, i) => { const k = 3 * i + 1; out[k] += weight * ((1 + slope) * xyz[k] - out[k]) })
    f = [...z.map((u) => swSat(u / 0.009)), ...v.map((u) => swSat(u / 0.28)), p, a[0], b[0], e[0], Math.abs(p) * p, p * p, ...slow(0.1)]
    out = out.map((u, i) => u + 0.001 * swDot(c.state_weights[i], f))
    const ratio = 1 - c.vertical_soften / (1 + (q / 16) ** 2)
    return out.map((u, i) => (i % 3 === 1 ? u * ratio : u))
  }
}
class SwayModel {
  /** c: NatuPy の係数（data/<体積>_<条件>.json の中身）。side: 'L' か 'R'（右は左の鏡写し）。
      softness: 1（標準）〜2、damping: 1（標準）〜0.25。標準以外は、見た目を調整するためのもの（FEM と比べたのは標準だけ） */
  constructor(c, { adult = false, side = 'L', softness = 1, damping = 1 } = {}) {
    if (adult !== true) throw new Error('このモデルは、大人の体だけが対象です。adult: true を渡してください')
    if (!(softness >= 1 && softness <= 2) || !(damping >= 0.25 && damping <= 1)) throw new Error('softness は 1〜2、damping は 0.25〜1')
    Object.assign(this, { c, side, softness, damping, sign: side === 'L' ? 1 : -1 })
    this.points = SWAY_POINTS.map((k) => c.readout.points[k])
    this.rest = Object.fromEntries(SWAY_POINTS.map((k, i) => [k, [this.sign * this.points[i].rest[0], this.points[i].rest[1], this.points[i].rest[2]]]))
    this.reset()
  }
  /** 立って止まった状態に戻す。場面が変わる・別の動きに移るときに呼ぶ */
  reset() { this.dyn = new SwayDynamics(this.c.dynamics); this.dyn.tune(this.softness, this.damping); this.history = new SwayHistory(); this.extra = this.c.readout400 ? new SwayExtra400(this.c.readout400) : null; this.force = [0, 0, 0]; this.last = null }
  forceAtRest(d) {
    const r = this.c.dynamics.center, w = d.slice(3, 6), euler = swCross(d.slice(6, 9), r), centrifugal = swCross(w, swCross(w, r))
    return [0, 1, 2].map((i) => d[i] - euler[i] - centrifugal[i] + (i === 1 ? SWAY_G : 0))
  }
  /** dt 秒進めて、19 点のずれ（m）を [x, y, z, x, y, z, …] で返す。
      drive: 胸郭の座標での 9 個の数 = 重力 − 加速度（m/s²）、回る速さ（rad/s）、回る速さの変化（rad/s²）。arm: 腕の振り（−1〜1）。
      1 回目は、始まりの入力を覚えるだけ */
  step(dt, drive, arm = 0) {
    let d = drive.map(Number), p = Number(arm)
    if (d.length !== 9 || !(dt > 0) || ![dt, p, ...d].every(Number.isFinite)) throw new Error('step() には、dt > 0 と、9 個の数が要る')
    if (this.side === 'R') { d = [-d[0], d[1], d[2], d[3], -d[4], -d[5], d[6], -d[7], -d[8]]; p = -p }
    if (this.last) {
      const [d0, p0] = this.last
      this.dyn.step(dt, d0, d, p0, p)
      if (this.c.volume_ml !== SWAY_REFERENCE_ML) this.force = swLag(this.force, this.forceAtRest(d0), this.forceAtRest(d), dt, 0.015)
    }
    this.last = [d, p]
    let out = this.read(p); if (this.extra) out = this.extra.step(dt, d, p, this.dyn.z, this.dyn.v, out)
    const history = this.history.step(dt, d, p), cap = this.c.history.cap_mm, W = this.c.history.weights
    for (let i = 0; i < out.length; i++) out[i] += 0.001 * Math.max(-cap, Math.min(cap, swDot(W[i], history)))
    for (let i = 0; i < out.length; i += 3) out[i] *= this.sign
    return out
  }
  read(p) {
    const z = this.dyn.z, limit = this.c.readout.bend_limit, bent = z.map((t) => t / Math.sqrt(1 + (t / limit) ** 2)), f = [...z, p]
    for (let i = 0; i < 5; i++) for (let j = i; j < 5; j++) f.push(bent[i] * bent[j])
    if (this.c.volume_ml !== SWAY_REFERENCE_ML) f.push(p * Math.abs(p), p * p, ...this.dyn.v.map((t) => t / Math.sqrt(1 + (t / 0.9) ** 2)), ...this.force.map((t) => t / Math.sqrt(1 + (t / 23) ** 2)))
    const out = []
    for (const point of this.points) {
      let d = point.weights.map((row) => swDot(f, row)); const size = Math.sqrt(swDot(d, d)), cap = point.limit
      if (size > cap) d = d.map((t) => t * (cap + 0.5 * cap * (1 - Math.exp(-(size - cap) / (0.5 * cap)))) / size)   // なめらかな安全弁。1.5 × cap を超えない
      out.push(...d)
    }
    return out
  }
}
if (typeof module !== 'undefined') module.exports = { SwayModel, SWAY_POINTS, SWAY_REST, SWAY_G }
