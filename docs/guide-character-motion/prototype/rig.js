/* イトハを動かす仕組み。1 枚の絵に網を張って曲げ、目と口だけを差し替える。ライブラリは使わない */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
/** 一次遅れ: tau 秒で、目標までの 63% を進む */
const lag = (now, goal, dt, tau) => now + (goal - now) * (1 - Math.exp(-dt / tau))
/** 指数分布 */
const expo = (mean) => -Math.log(1 - Math.random()) * mean
/** 1 次元のパーリンノイズ（-1〜1 ほど） */
const makeNoise = () => {
  const g = Array.from({ length: 256 }, () => Math.random() * 2 - 1)
  return (x) => {
    const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10)
    return lerp(g[i & 255] * f, g[(i + 1) & 255] * (f - 1), u) * 2
  }
}
/** ばね（行き過ぎて戻る・遅れて付いてくる動き） */
class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0 }
  step(goal, dt) {
    for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) {
      this.v += (this.k * (goal - this.x) - this.c * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}

/* 音ごとの口の形（ビゼム）: どの絵を、どれだけ開いて使うか */
const VISEME = {
  a: { mouth: 'big', open: 0.9, wide: 0.92 },
  i: { mouth: 'wide', open: 0.55, wide: 1.08 },
  u: { mouth: 'small', open: 0.72, wide: 0.8 },
  e: { mouth: 'wide', open: 0.95, wide: 1 },
  o: { mouth: 'small', open: 1.15, wide: 1.15 },
  n: { mouth: 'close', open: 0, wide: 1 }
}
/* 直した口: 1 本の線の形を数で決め、音から音へ、なめらかに形を変える。色と線の太さは元の絵に合わせる
   w=幅の半分, h=開き, s=上の線のたわみ（+ は下、- は上）, c=口の端の高さ */
const LIPS_SHAPE = {
  a: { w: 21, h: 36, s: -2, c: 5 },
  i: { w: 21, h: 9, s: 3, c: 7 },
  u: { w: 8, h: 16, s: -5, c: 15 },
  e: { w: 17, h: 19, s: 0, c: 7 },
  o: { w: 11.5, h: 25, s: -8, c: 14 },
  n: { w: 15, h: 0, s: 4, c: 10 },
  rest: { w: 24, h: 0, s: 14, c: 3 },
  flat: { w: 11, h: 0, s: 0, c: 14 }
}
const ROWS = { a: 'あかさたなはまやらわがざだばぱぁゃ', i: 'いきしちにひみりぎじぢびぴぃ', u: 'うくすつぬふむゆるぐずづぶぷぅゅ', e: 'えけせてねへめれげぜでべぺぇ', o: 'おこそとのほもよろをごぞどぼぽぉょ' }
const LIPS = 'まみむめもばびぶべぼぱぴぷぺぽ'
const vowel = (c) => Object.keys(ROWS).find((v) => ROWS[v].includes(c))
/** 読みがなを、口の形と長さの並びにする */
function visemes(yomi) {
  const out = []
  for (const c of yomi) {
    const before = out.at(-1)?.[0]
    if ('、。！？'.includes(c)) out.push(['n', c === '、' ? 0.22 : 0.42, c])
    // のばす音: 「ー」のほか、「どう」の「う」は「お」、「せい」の「い」は「え」の口のまま
    else if (c === 'ー' || (c === 'う' && before === 'o') || (c === 'い' && before === 'e')) out.push([before ?? 'n', 0.11, c])
    else if ('んっ'.includes(c)) out.push(['n', 0.09, c])
    else if (vowel(c)) {
      if ('ゃゅょぁぃぅぇぉ'.includes(c) && out.length) out.pop()
      if (LIPS.includes(c)) out.push(['n', 0.06, c, true])
      out.push([vowel(c), LIPS.includes(c) ? 0.085 : 0.115, c])
    }
  }
  return out
}

const VIEW = { x: 34, y: 78, w: 444, h: 426 }
/* 手の動く範囲と、ひじ（弧の軸） */
const HANDS = {
  point: [[150, 385, 62, 150, 520]],
  think: [],
  cheer: [[172, 400, 46, 150, 515], [346, 400, 46, 368, 515]],
  show: [[425, 440, 60, 350, 512]],
  joy: [[257, 480, 46, 257, 530]],
  talk: []
}

const VERT = `
attribute vec2 p; varying vec2 uv;
uniform vec4 view; uniform vec2 yaw; uniform float roll, breath, squash, brow, lean;
uniform vec2 ear; uniform float hair; uniform vec4 handA, handB; uniform vec4 handR; uniform vec2 handAng;
vec2 spin(vec2 q, vec2 c, float a){ vec2 d=q-c; float s=sin(a), k=cos(a); return c+vec2(d.x*k-d.y*s, d.x*s+d.y*k); }
void main(){
  uv = (p-view.xy)/view.zw; vec2 q = p;
  float head = 1.0-smoothstep(352.0,432.0,p.y);
  // まゆ
  float b = exp(-pow((p.y-242.0)/11.0,2.0))*(exp(-pow((p.x-211.0)/30.0,2.0))+exp(-pow((p.x-302.0)/30.0,2.0)));
  q.y -= brow*b;
  // 顔の向き: 中央ほど大きくずらし、面ごと曲げる
  vec2 f = (p-vec2(257.0,290.0))/vec2(150.0,135.0);
  float dome = exp(-dot(f,f)*1.1);
  q += yaw*vec2(13.0,8.0)*dome*head;
  q.x += yaw.x*4.0*head;
  q.x -= yaw.x*(p.x-257.0)*(p.x-257.0)/9000.0*head;
  // 耳は付け根を軸に、外側ほど大きく遅れる
  float band = smoothstep(205.0,240.0,p.y)*(1.0-smoothstep(322.0,345.0,p.y));
  q = spin(q, vec2(140.0,246.0), ear.x*(1.0-smoothstep(92.0,146.0,p.x))*band);
  q = spin(q, vec2(372.0,246.0), ear.y*smoothstep(366.0,420.0,p.x)*band);
  // 毛先
  float tip = smoothstep(285.0,350.0,p.y)*(1.0-smoothstep(352.0,366.0,p.y))*smoothstep(78.0,108.0,abs(p.x-257.0))*(1.0-smoothstep(142.0,160.0,abs(p.x-257.0)));
  q.x += hair*tip;
  // 首をかしげる
  q = spin(q, vec2(257.0,392.0), roll*head);
  // 手はひじを軸に弧をえがく
  float ha = 1.0-smoothstep(0.55,1.25,distance(p,handA.xy)/max(handR.x,1.0));
  q = spin(q, handA.zw, handAng.x*ha);
  float hb = 1.0-smoothstep(0.55,1.25,distance(p,handB.xy)/max(handR.y,1.0));
  q = spin(q, handB.zw, handAng.y*hb);
  // 息: 肩と胸が上がり、頭も少し持ち上がる
  float up = 1.0-smoothstep(430.0,504.0,p.y);
  q.y -= breath*(2.6*up + 1.6*exp(-pow((p.y-455.0)/38.0,2.0)));
  q.x += (p.x-257.0)*0.006*breath*exp(-pow((p.y-465.0)/34.0,2.0));
  // 体全体: 下の端は動かさない
  float t = (504.0-p.y)/400.0;
  q.x += lean*t*t;
  q.y = 504.0-(504.0-q.y)*squash; q.x = 257.0+(q.x-257.0)/sqrt(squash);
  vec2 n = (q-view.xy)/view.zw;
  gl_Position = vec4(n.x*2.0-1.0, 1.0-n.y*2.0, 0.0, 1.0);
}`
const FRAG = `precision mediump float; varying vec2 uv; uniform sampler2D tex; void main(){ gl_FragColor = texture2D(tex, uv); }`

let partsPromise
/** 部品は 1 回だけ読む */
function loadParts() {
  return (partsPromise ??= (async () => {
    const img = {}
    await Promise.all(Object.entries(PART_URLS).map(async ([k, src]) => {
      const i = new Image(); i.src = src; await i.decode(); img[k] = i
    }))
    return img
  })())
}

const actors = new Set()
let last = 0
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now
  for (const a of actors) if (a.visible) a.tick(dt)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

class Itoha {
  /** natural=false は、比べるための「決まったとおりに動くだけ」の版 */
  constructor(canvas, { natural = true, lips = 'drawn' } = {}) {
    this.lips = lips; this.lip = { ...LIPS_SHAPE.rest }; this.rate = 1; this.hold = null
    Object.assign(this, { canvas, natural, t: Math.random() * 9, pose: 'talk', prev: 'talk', mix: 1, visible: false, still: false, dead: false })
    this.noise = [makeNoise(), makeNoise(), makeNoise()]
    this.blinkIn = natural ? expo(2.5) + 0.8 : 3; this.blinkT = -1
    this.gaze = { x: 0, y: 0 }; this.eye = { x: 0, y: 0 }; this.face = { x: 0, y: 0 }
    this.target = null; this.queue = []; this.sound = 'n'; this.left = 0; this.open = 0; this.mouth = 'close'; this.wide = 1; this.shape = 1
    this.squash = new Spring(260, 15); this.ears = [new Spring(90, 7), new Spring(70, 6)]; this.hairS = new Spring(60, 5.5); this.browS = new Spring(200, 14); this.hand = new Spring(150, 11)
    this.browGoal = 0; this.crouch = 0; this.pending = null; this.roll = 0; this.clock = 0
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'イトハ')
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.resize() })
    this.io.observe(canvas); actors.add(this)
    this.ready = loadParts().then((img) => { this.img = img; this.initGL(); this.resize(); this.draw() })
  }
  destroy() { actors.delete(this); this.io.disconnect(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext() }
  initGL() {
    this.face2d = document.createElement('canvas'); this.ctx = this.face2d.getContext('2d')
    const gl = (this.gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true }))
    if (!gl) { this.flat = this.canvas.getContext('2d'); return }   // 使えない端末では、止まった絵を出す
    const prog = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog); gl.useProgram(prog)
    const N = 44, pts = [], idx = []
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pts.push(VIEW.x + VIEW.w * i / N, VIEW.y + VIEW.h * j / N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1) }
    this.count = idx.length
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.u = new Proxy({}, { get: (c, k) => (c[k] ??= gl.getUniformLocation(prog, k)) })
  }
  resize() {
    if (!this.img) return
    const w = Math.round(this.canvas.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!w) return
    const h = Math.round(w * VIEW.h / VIEW.w)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      for (const c of [this.canvas, this.face2d]) { c.width = w; c.height = h }
      this.draw()
    }
  }

  /* ---- 外から使う命令 ---- */
  /** 姿を変える。予備動作で一度沈んでから変わり、少し行き過ぎて戻る */
  act(pose) {
    if (pose === this.pose && !this.pending) return
    if (this.still || !this.natural) { this.prev = this.pose = pose; this.mix = 1; this.draw(); return }
    this.pending = pose; this.crouch = 0.13
  }
  /** 見る先。DOM の要素か、{x, y}（画面の座標）。null で正面 */
  look(target) { this.target = target }
  /** 読みがなに合わせて口を動かす */
  speak(yomi) { this.queue = visemes(yomi); this.left = 0; return this.queue.reduce((s, v) => s + v[1], 0) }
  hush() { this.queue = []; this.left = 0; this.sound = 'n' }
  setStill(v) {
    this.still = v
    if (v) { this.hush(); this.lip = { ...LIPS_SHAPE.rest }; this.open = 0; this.mouth = 'close'; this.blinkT = -1; this.eye = { x: 0, y: 0 }; this.face = { x: 0, y: 0 }; this.pending = null; this.mix = 1; this.draw() }
  }

  tick(dt) {
    if (!this.img || this.still) return
    this.t += dt; const N = this.natural
    // 見る向き: 目の位置から相手への角度（逆正接）と、近さ
    let gx = 0, gy = 0
    if (this.target) {
      const r = this.canvas.getBoundingClientRect(), o = this.target.getBoundingClientRect?.()
      const tx = o ? o.left + o.width / 2 : this.target.x, ty = o ? o.top + o.height / 2 : this.target.y
      const dx = tx - (r.left + r.width / 2), dy = ty - (r.top + r.height * 0.48)
      const ang = Math.atan2(dy, dx), far = Math.min(1, Math.hypot(dx, dy) / (r.width * 0.9))
      gx = Math.cos(ang) * far; gy = Math.sin(ang) * far
    } else if (this.pose === 'think') { gx = 0.75; gy = -0.8 }
    else if (N) { // 何もないときも、ときどき目を小さく動かす
      if ((this.idle = (this.idle ?? 0) - dt) <= 0) { this.idle = 0.7 + expo(1.8); this.wander = Math.random() < 0.6 ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.3 } }
      gx = this.wander.x; gy = this.wander.y
    }
    // 目が先に動き、頭は一次遅れで追う
    const jump = Math.hypot(gx - this.gaze.x, gy - this.gaze.y); this.gaze = { x: gx, y: gy }
    if (N && jump > 0.7 && this.blinkT < 0) this.blinkT = 0          // 大きく見る先を変えるときは、まばたきをはさむ
    const eyeTau = N ? 0.045 : 0.12, faceTau = N ? 0.32 : 0.12
    const fx = this.face.x
    for (const k of ['x', 'y']) { const g = k === 'x' ? gx : gy; this.eye[k] = lag(this.eye[k], g, dt, eyeTau); this.face[k] = lag(this.face[k], g * 0.8, dt, faceTau) }
    const faceV = (this.face.x - fx) / dt

    // まばたき: 間隔は指数分布。閉じるのは速く、開くのはゆっくり
    if (this.blinkT >= 0) { this.blinkT += dt; if (this.blinkT > 0.24) { this.blinkT = -1; this.blinkIn = N ? (Math.random() < 0.15 ? 0.12 : 0.7 + expo(3.2)) : 3 } }
    else if ((this.blinkIn -= dt) <= 0) this.blinkT = 0
    const b = this.blinkT
    this.lid = b < 0 ? 0 : N ? (b < 0.07 ? b / 0.07 : b < 0.1 ? 1 : 1 - (b - 0.1) / 0.14) : (b < 0.12 ? 1 : 0)

    // 口: 速く開いて、ゆっくり閉じる
    this.left -= dt * this.rate
    while (this.left <= 0 && this.queue.length) { const [s, d, c, lipsShut] = this.queue.shift(); this.sound = s; this.shut = lipsShut; this.onSound?.(c, s); this.left += d; if (!this.queue.length) this.ending = true }
    if (this.left <= 0 && !this.queue.length) this.sound = 'n'
    if (this.hold) this.sound = this.hold
    const speaking = this.queue.length > 0 || this.left > 0
    if (N) {
      const v = VISEME[this.sound]
      if (v.open > 0) { if (this.mouth !== v.mouth && this.open < 0.95) this.mouth = v.mouth; this.shape = lag(this.shape, v.wide, dt, 0.03) }
      this.open = lag(this.open, v.open, dt, v.open > this.open ? 0.03 : 0.075)
      const S = LIPS_SHAPE[!speaking && !this.hold ? (this.pose === 'think' ? 'flat' : 'rest') : this.sound], tau = S.h > this.lip.h ? 0.028 : this.shut && speaking ? 0.014 : 0.06   // ま・ば・ぱ行は、唇をすばやく閉じきる
      for (const k in this.lip) this.lip[k] = lag(this.lip[k], S[k], dt, tau)
    } else { this.open = speaking && Math.floor(this.t * 6) % 2 ? 1 : 0; this.mouth = 'small'; this.shape = 1 }

    // 姿の切り替え: 予備動作 → 切り替え → 行き過ぎて戻る
    if (this.pending && (this.crouch -= dt) <= 0) { this.prev = this.pose; this.pose = this.pending; this.pending = null; this.mix = 0; this.squash.v += 1.15; this.hand.x = -0.34; this.hand.v = 0; this.browS.v += 60 }
    this.mix = Math.min(1, this.mix + dt / 0.09)
    const sq = N ? this.squash.step(this.pending ? -0.045 : 0, dt) : 0

    // 息は 4 秒の正弦波、立ち姿の揺れはパーリンノイズ
    const breath = N ? Math.sin(this.t * Math.PI / 2) : Math.sin(this.t * Math.PI)
    const sway = N ? this.noise[0](this.t * 0.33) : Math.sin(this.t * 1.8)
    const talk = speaking && N ? this.noise[2](this.t * 1.9) : 0
    this.roll = N ? lag(this.roll, this.noise[1](this.t * 0.27) * 0.035 + talk * 0.022 + this.face.x * 0.03 + (this.pose === 'think' ? 0.045 : 0), dt, 0.16) : sway * 0.03
    // 耳と毛先は、頭の動きに遅れて付いてくる（左右で少しずらす）
    const pull = N ? clamp(-faceV * 0.05 - (this.squash.v) * 0.09, -0.35, 0.35) : 0
    const e0 = N ? this.ears[0].step(pull + Math.sin(this.t * 1.57 - 0.9) * 0.022, dt) : 0, e1 = N ? this.ears[1].step(-pull * 0.6 - faceV * 0.03 - Math.sin(this.t * 1.57 - 1.35) * 0.022, dt) : 0
    const hair = N ? this.hairS.step(-faceV * 2.2 - sway * 1.4, dt) : 0
    const brow = N ? this.browS.step(Math.max(0, talk) * 2.5 + (this.pose === 'cheer' ? 2 : 0), dt) : 0
    const wave = N ? this.hand.step((this.pose === 'cheer' ? Math.sin(this.t * 5) * 0.035 : Math.sin(this.t * 1.57 - 0.6) * 0.02) + talk * 0.05, dt) : 0
    this.m = { yaw: [this.face.x, this.face.y], roll: this.roll, breath, squash: 1 + sq, brow, lean: sway * (N ? 3.2 : 4), ear: [e0, e1], hair, wave }
    this.draw()
  }

  /** 目と口を描き入れた 1 枚を作る */
  compose() {
    const { ctx, img } = this, k = this.face2d.width / VIEW.w
    ctx.setTransform(k, 0, 0, k, -VIEW.x * k, -VIEW.y * k); ctx.clearRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h)
    ctx.imageSmoothingQuality = 'high'
    if (this.mix < 1) ctx.drawImage(img[this.prev], 0, 0, 512, 512)
    ctx.globalAlpha = this.mix; ctx.drawImage(img[this.pose], 0, 0, 512, 512); ctx.globalAlpha = 1
    // 目と口は 1 回だけ描く。切り替えの途中で二重に透けないよう、前の位置から次の位置へつなぐ
    {
      const A = META.poses[this.prev], B = META.poses[this.pose], mid = (a, b) => a.map((v, i) => lerp(v, b[i], this.mix))
      const P = { nose: mid(A.nose, B.nose), eyes: A.eyes.map((e, i) => mid(e, B.eyes[i])), skin: mid(A.skin, B.skin).map(Math.round) }
      const pose = this.mix < 0.5 ? this.prev : this.pose
      const skin = `rgb(${P.skin})`, ink = `rgb(${META.eye.ink})`, E = META.eye
      for (const [ex, ey] of P.eyes) {
        if (pose === 'joy') { ctx.drawImage(img.happy, ex + E.happy.dx, ey + E.happy.dy, E.happy.w, E.happy.h); continue }
        const cx = ex, cy = ey + 27, lid = this.lid ?? 0
        if (lid < 0.9) {
          ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, 27, 26, 0, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip()
          ctx.drawImage(img.pupil, ex + E.pupil.dx + this.eye.x * 8, ey + E.pupil.dy + this.eye.y * 4.5, E.pupil.w, E.pupil.h); ctx.restore()
          ctx.drawImage(img.ring, ex + E.ring.dx, ey + E.ring.dy, E.ring.w, E.ring.h)
          if (lid > 0.02) {
            const y = lerp(cy - 27, cy + 12, lid), half = 28 * Math.sqrt(Math.max(0.05, 1 - ((y - cy) / 30) ** 2)), bow = lerp(-16, 8, lid)
            ctx.beginPath(); ctx.moveTo(cx - 34, cy - 31); ctx.lineTo(cx + 34, cy - 31); ctx.lineTo(cx + 34, y + 2); ctx.lineTo(cx + half, y + 2); ctx.quadraticCurveTo(cx, y + bow, cx - half, y + 2); ctx.lineTo(cx - 34, y + 2); ctx.closePath()
            ctx.save(); ctx.clip(); ctx.beginPath(); ctx.ellipse(cx, cy, 32.5, 31.5, 0, 0, 7); ctx.fillStyle = skin; ctx.fill(); ctx.restore()
            ctx.beginPath(); ctx.moveTo(cx - half, y + 2); ctx.quadraticCurveTo(cx, y + bow, cx + half, y + 2); ctx.strokeStyle = ink; ctx.lineWidth = 4.6; ctx.lineCap = 'round'; ctx.stroke()
          }
        } else {
          ctx.beginPath(); ctx.moveTo(cx - 25, cy + 9); ctx.quadraticCurveTo(cx, cy + 25, cx + 25, cy + 9); ctx.strokeStyle = ink; ctx.lineWidth = 4.8; ctx.lineCap = 'round'; ctx.stroke()
        }
      }
      const [nx, ny] = P.nose, rest = pose === 'think' ? 'flat' : pose === 'joy' ? 'wide' : 'close'
      const open = this.open > 0.2, name = open ? (pose === 'think' && this.mouth === 'big' ? 'small' : this.mouth) : rest, M = META.mouths[name]
      const sx = open ? this.shape : 1, sy = open ? this.open * (pose === 'think' ? 0.8 : 1) : 1
      if (this.lips === 'drawn' && this.natural && !(pose === 'joy' && this.lip.h < 1)) this.drawLips(ctx, nx, ny + META.mouthTop, pose === 'think' ? 0.75 : 1)
      else ctx.drawImage(img['mouth-' + name], nx - M.w / 2 * sx, ny + META.mouthTop, M.w * sx, M.h * sy)
      ctx.drawImage(img.nose, nx - META.nose.w / 2, ny + META.nose.dy, META.nose.w, META.nose.h)
    }
  }
  drawLips(ctx, x, y, size) {
    const { w, h, s, c } = this.lip, W = w * size, mid = c + s, low = c + (4 / 3) * (s + h * size)
    ctx.strokeStyle = `rgb(${META.eye.ink})`; ctx.lineWidth = 4.4; ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y + Math.max(0, mid - (h > 6 && s < -3 ? 5 : 0))); ctx.lineWidth = 3; ctx.stroke()   // 鼻の下の線
    ctx.beginPath(); ctx.moveTo(x - W, y + c); ctx.quadraticCurveTo(x, y + c + 2 * s, x + W, y + c)
    if (h > 0.6) { ctx.bezierCurveTo(x + W, y + low, x - W, y + low, x - W, y + c); ctx.closePath(); ctx.fillStyle = '#e99f8b'; ctx.fill() }
    ctx.lineWidth = 4.4; ctx.stroke()
  }
  draw() {
    if (!this.img || !this.face2d.width || !this.canvas.width) return
    this.compose()
    const gl = this.gl
    if (!gl) { this.flat.clearRect(0, 0, this.canvas.width, this.canvas.height); this.flat.drawImage(this.face2d, 0, 0); return }
    const zero = { yaw: [0, 0], roll: 0, breath: 0, squash: 1, brow: 0, lean: 0, ear: [0, 0], hair: 0, wave: 0 }
    const m = this.still ? zero : (this.m ?? zero), u = this.u, H = HANDS[this.pose], a = H[0] ?? [-999, -999, 1, 0, 0], b = H[1] ?? [-999, -999, 1, 0, 0]
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.face2d)
    gl.uniform4f(u.view, VIEW.x, VIEW.y, VIEW.w, VIEW.h); gl.uniform2f(u.yaw, ...m.yaw); gl.uniform2f(u.ear, ...m.ear)
    for (const k of ['roll', 'breath', 'squash', 'brow', 'lean', 'hair']) gl.uniform1f(u[k], m[k])
    gl.uniform4f(u.handA, a[0], a[1], a[3], a[4]); gl.uniform4f(u.handB, b[0], b[1], b[3], b[4]); gl.uniform4f(u.handR, a[2], b[2], 0, 0)
    const dir = this.pose === 'show' ? -1 : 1
    gl.uniform2f(u.handAng, m.wave * dir, -m.wave)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0)
  }
}
