import type { HelperPose } from '../helper/types'

/** 描く範囲（もとの絵の画素） */
export const VIEW = { x: 34, y: 78, w: 444, h: 426 }
/** 網の目の数（縦・横） */
const DIVISIONS = 44

/** 1 コマ分の体の動き。角度はラジアン、長さはもとの絵の画素 */
export interface BodyMotion {
  yaw: readonly [number, number]
  roll: number
  breath: number
  squash: number
  brow: number
  lean: number
  ears: readonly [number, number]
  hair: number
  wave: number
}

export const AT_REST: BodyMotion = {
  yaw: [0, 0],
  roll: 0,
  breath: 0,
  squash: 1,
  brow: 0,
  lean: 0,
  ears: [0, 0],
  hair: 0,
  wave: 0
}

interface Hand {
  /** 手の中心と、動く範囲の半径 */
  x: number
  y: number
  r: number
  /** ひじ。弧の軸 */
  elbow: readonly [number, number]
}
const NO_HAND: Hand = { x: -999, y: -999, r: 1, elbow: [0, 0] }
const HANDS: Partial<Record<HelperPose, [Hand, Hand?]>> = {
  point: [{ x: 150, y: 385, r: 62, elbow: [150, 520] }],
  cheer: [
    { x: 172, y: 400, r: 46, elbow: [150, 515] },
    { x: 346, y: 400, r: 46, elbow: [368, 515] }
  ],
  show: [{ x: 425, y: 440, r: 60, elbow: [350, 512] }],
  joy: [{ x: 257, y: 480, r: 46, elbow: [257, 530] }]
}

const VERTEX = `
attribute vec2 p; varying vec2 uv;
uniform vec4 view; uniform vec2 yaw; uniform float roll, breath, squash, brow, lean;
uniform vec2 ears; uniform float hair; uniform vec4 handA, handB; uniform vec2 handR, handAng;
vec2 spin(vec2 q, vec2 c, float a){ vec2 d=q-c; float s=sin(a), k=cos(a); return c+vec2(d.x*k-d.y*s, d.x*s+d.y*k); }
void main(){
  uv = (p-view.xy)/view.zw; vec2 q = p;
  float head = 1.0-smoothstep(352.0,432.0,p.y);
  // まゆ
  float b = exp(-pow((p.y-242.0)/11.0,2.0))*(exp(-pow((p.x-211.0)/30.0,2.0))+exp(-pow((p.x-302.0)/30.0,2.0)));
  q.y -= brow*b;
  // 顔の向き: 中央ほど大きくずらし、面ごと曲げる
  vec2 f = (p-vec2(257.0,290.0))/vec2(150.0,135.0);
  q += yaw*vec2(13.0,8.0)*exp(-dot(f,f)*1.1)*head;
  q.x += yaw.x*4.0*head;
  q.x -= yaw.x*(p.x-257.0)*(p.x-257.0)/9000.0*head;
  // 耳は付け根を軸に、外側ほど大きく動く
  float band = smoothstep(205.0,240.0,p.y)*(1.0-smoothstep(322.0,345.0,p.y));
  q = spin(q, vec2(140.0,246.0), ears.x*(1.0-smoothstep(92.0,146.0,p.x))*band);
  q = spin(q, vec2(372.0,246.0), ears.y*smoothstep(366.0,420.0,p.x)*band);
  // 毛先
  float side = abs(p.x-257.0);
  q.x += hair*smoothstep(285.0,350.0,p.y)*(1.0-smoothstep(352.0,366.0,p.y))*smoothstep(78.0,108.0,side)*(1.0-smoothstep(142.0,160.0,side));
  // 首をかしげる
  q = spin(q, vec2(257.0,392.0), roll*head);
  // 手はひじを軸に弧をえがく
  q = spin(q, handA.zw, handAng.x*(1.0-smoothstep(0.55,1.25,distance(p,handA.xy)/handR.x)));
  q = spin(q, handB.zw, handAng.y*(1.0-smoothstep(0.55,1.25,distance(p,handB.xy)/handR.y)));
  // 息: 肩と胸が上がり、頭も少し持ち上がる
  q.y -= breath*(2.6*(1.0-smoothstep(430.0,504.0,p.y)) + 1.6*exp(-pow((p.y-455.0)/38.0,2.0)));
  q.x += (p.x-257.0)*0.006*breath*exp(-pow((p.y-465.0)/34.0,2.0));
  // 体全体: 下の端は動かさない
  float t = (504.0-p.y)/400.0;
  q.x += lean*t*t;
  q.y = 504.0-(504.0-q.y)*squash; q.x = 257.0+(q.x-257.0)/sqrt(squash);
  vec2 n = (q-view.xy)/view.zw;
  gl_Position = vec4(n.x*2.0-1.0, 1.0-n.y*2.0, 0.0, 1.0);
}`
const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D tex; void main(){ gl_FragColor = texture2D(tex, uv); }`

export type DrawMesh = (picture: HTMLCanvasElement, pose: HelperPose, motion: BodyMotion) => void

/** 絵に網を張り、体の動きに合わせて曲げて描く関数を作る。WebGL が使えなければ null */
export function createMesh(canvas: HTMLCanvasElement): DrawMesh | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT]
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  const points: number[] = []
  const triangles: number[] = []
  for (let j = 0; j <= DIVISIONS; j++)
    for (let i = 0; i <= DIVISIONS; i++) {
      points.push(VIEW.x + (VIEW.w * i) / DIVISIONS, VIEW.y + (VIEW.h * j) / DIVISIONS)
      if (i === DIVISIONS || j === DIVISIONS) continue
      const a = j * (DIVISIONS + 1) + i
      const below = a + DIVISIONS + 1
      triangles.push(a, a + 1, below, a + 1, below + 1, below)
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  const names = [
    ...['view', 'yaw', 'roll', 'breath', 'squash', 'brow', 'lean'],
    ...['ears', 'hair', 'handA', 'handB', 'handR', 'handAng']
  ]
  const at = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]))
  gl.uniform4f(at.view, VIEW.x, VIEW.y, VIEW.w, VIEW.h)

  return (picture, pose, motion) => {
    const [a, b = NO_HAND] = HANDS[pose] ?? [NO_HAND]
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.uniform2f(at.yaw, ...motion.yaw)
    gl.uniform2f(at.ears, ...motion.ears)
    for (const name of ['roll', 'breath', 'squash', 'brow', 'lean', 'hair'] as const)
      gl.uniform1f(at[name], motion[name])
    gl.uniform4f(at.handA, a.x, a.y, ...a.elbow)
    gl.uniform4f(at.handB, b.x, b.y, ...b.elbow)
    gl.uniform2f(at.handR, a.r, b.r)
    // 右に出した手は、左の手と反対に回す
    gl.uniform2f(at.handAng, pose === 'show' ? -motion.wave : motion.wave, -motion.wave)
    gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0)
  }
}
