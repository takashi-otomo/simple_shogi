import { bindTexture, createProgram, releaseContext } from '../helper/webgl'
import { FACE, SIZE, VIEW, type KyokoParts } from './parts'

/** 1 コマ分の動き。角度はラジアン、長さはもとの絵の画素 */
export interface PortraitMotion {
  yaw: readonly [number, number]
  gaze: readonly [number, number]
  roll: number
  breath: number
  lean: number
  smile: number
  jaw: number
}

export const AT_REST: PortraitMotion = {
  yaw: [0, 0],
  gaze: [0, 0],
  roll: 0,
  breath: 0,
  lean: 0,
  smile: 0,
  jaw: 0
}

const VERTEX = `
attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`
const FRAGMENT = `
precision highp float; varying vec2 v; uniform sampler2D base, face; uniform vec4 view, box;
uniform vec2 yaw, gaze; uniform float roll, breath, lean, smile, jaw;
float bump(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return exp(-dot(d,d)); }
void main(){
  vec2 p = view.xy + v*view.zw, q = p;
  // 頭の重み: 首の下と、頭から離れた背景では 0 になる
  float side = 1.-smoothstep(195.,330.,abs(p.x-513.));
  float head = (1.-smoothstep(560.,735.,p.y))*side;
  float body = smoothstep(600.,760.,p.y);
  float a = -roll*head; vec2 c = vec2(513.,700.), d = q-c;
  q = c+vec2(d.x*cos(a)-d.y*sin(a), d.x*sin(a)+d.y*cos(a));
  // 顔の向き: 中央ほど大きくずらす
  q -= yaw*(vec2(6.5,4.)*bump(p,vec2(513.,430.),vec2(120.,130.)) + vec2(2.5,1.5)*head);
  q.x -= lean*(1.-smoothstep(500.,1000.,p.y))*side;
  // 息: 胸と肩がわずかに上がる
  q.y += breath*(2.2*body*(1.-smoothstep(900.,1020.,p.y)) + 1.1*head);
  // ほほえみ: 口の端と、目の下をわずかに上げる
  float cl = bump(q,vec2(470.,508.),vec2(17.,15.)), cr = bump(q,vec2(555.,508.),vec2(17.,15.));
  float cheeks = bump(q,vec2(456.,408.),vec2(28.,8.)) + bump(q,vec2(569.,408.),vec2(28.,8.));
  q.y += smile*(3.2*(cl+cr) + 1.3*cheeks);
  q.x += smile*1.6*(cl-cr);
  // 口を開くと、あごの先がわずかに下がる
  q.y -= jaw*2.6*bump(q,vec2(513.,582.),vec2(62.,26.));
  // 目線
  q -= gaze*(bump(q,vec2(456.,389.),vec2(16.,11.))+bump(q,vec2(568.,390.),vec2(16.,11.)));
  vec2 f = (q-box.xy)/box.zw;
  bool inside = f.x>0. && f.x<1. && f.y>0. && f.y<1.;
  vec3 outer = texture2D(base, q/${SIZE}.).rgb, inner = texture2D(face, f).rgb;
  gl_FragColor = vec4(inside ? inner : outer, 1.);
}`

export interface Portrait {
  draw(face: HTMLCanvasElement, motion: PortraitMotion): void
  destroy(): void
}

/** 1 枚の絵をわずかに曲げて描く仕組みを作る。WebGL が使えなければ null */
export function createPortrait(canvas: HTMLCanvasElement, parts: KyokoParts): Portrait | null {
  const gl = canvas.getContext('webgl', { antialias: false })
  const program = gl && createProgram(gl, VERTEX, FRAGMENT)
  if (!gl || !program) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const names = ['base', 'face', 'view', 'box', 'yaw', 'gaze'] as const
  const amounts = ['roll', 'breath', 'lean', 'smile', 'jaw'] as const
  const at = Object.fromEntries(
    [...names, ...amounts].map((name) => [name, gl.getUniformLocation(program, name)])
  )
  gl.activeTexture(gl.TEXTURE0)
  bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, parts.base)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.activeTexture(gl.TEXTURE1)
  bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
  gl.uniform1i(at.base, 0)
  gl.uniform1i(at.face, 1)
  gl.uniform4f(at.view, VIEW.x, VIEW.y, VIEW.size, VIEW.size)
  gl.uniform4f(at.box, FACE.x, FACE.y, FACE.w, FACE.h)

  return {
    draw(face, motion) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, face)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.uniform2f(at.yaw, ...motion.yaw)
      gl.uniform2f(at.gaze, ...motion.gaze)
      for (const name of amounts) gl.uniform1f(at[name], motion[name])
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    destroy: () => releaseContext(gl)
  }
}
