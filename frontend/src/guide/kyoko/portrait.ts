import { bindTexture, createProgram, releaseContext } from '../helper/webgl'
import { FACE, HANDS, SIZE, VIEW, type HandName, type KyokoParts } from './parts'

/** 1 コマ分の動き。角度はラジアン、長さはもとの絵の画素 */
export interface PortraitMotion {
  yaw: readonly [number, number]
  gaze: readonly [number, number]
  roll: number
  breath: number
  lean: number
  smile: number
  jaw: number
  /** 毛先の、頭からの遅れ */
  hair: number
  /** 跳ねた高さ */
  hop: number
  /** 出している手と、上がり具合（0 で画面の下、1 で決まった位置）、手首の振り */
  hand: HandName | null
  raise: number
  wave: number
}

export const AT_REST: PortraitMotion = {
  yaw: [0, 0],
  gaze: [0, 0],
  roll: 0,
  breath: 0,
  lean: 0,
  smile: 0,
  jaw: 0,
  hair: 0,
  hop: 0,
  hand: null,
  raise: 0,
  wave: 0
}

const VERTEX = `
attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`
const FRAGMENT = `
precision highp float; varying vec2 v; uniform sampler2D base, face, hand; uniform vec4 view, box, handBox;
uniform vec2 yaw, gaze, pivot; uniform float roll, breath, lean, smile, jaw, hair, hop, raise, wave, shown;
vec4 handAt(vec2 p){
  vec2 f = (p-handBox.xy)/handBox.zw;
  // 枝分かれの中で読むと、枠の境目に線が出る。先に読んでから、枠の外を消す
  vec4 c = texture2D(hand, f);
  return c*step(0., f.x)*step(f.x, 1.)*step(0., f.y)*step(f.y, 1.);
}
float bump(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return exp(-dot(d,d)); }
void main(){
  vec2 p = view.xy + v*view.zw;
  p.y += hop;
  vec2 q = p;
  // 頭の重み: 首の下と、頭から離れた背景では 0 になる
  float side = 1.-smoothstep(195.,330.,abs(p.x-513.));
  float head = (1.-smoothstep(560.,735.,p.y))*side;
  float body = smoothstep(600.,760.,p.y);
  float a = -roll*head; vec2 c = vec2(513.,700.), d = q-c;
  q = c+vec2(d.x*cos(a)-d.y*sin(a), d.x*sin(a)+d.y*cos(a));
  // 顔の向き: 中央ほど大きくずらす
  q -= yaw*(vec2(6.5,4.)*bump(p,vec2(513.,430.),vec2(120.,130.)) + vec2(2.5,1.5)*head);
  q.x -= lean*(1.-smoothstep(500.,1000.,p.y))*side;
  // 毛先は、頭より遅れて揺れる
  q.x -= hair*smoothstep(430.,650.,p.y)*(1.-smoothstep(655.,700.,p.y))*smoothstep(75.,105.,abs(p.x-513.))*(1.-smoothstep(165.,230.,abs(p.x-513.)));
  // 息: 胸と肩が上がり、頭も少しつられる
  q.y += breath*(7.*body*(1.-smoothstep(900.,1020.,p.y)) + 3.5*head);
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
  vec3 color = inside ? inner : outer;
  // 手: ひじを軸に、下から持ち上げる。体の上に、うすい影を落とす
  if (shown > 0.) {
    vec2 h = p-pivot; h.y -= (1.-raise)*(1024.-handBox.y) - breath*5.; h.x -= lean*.4;
    h = pivot+vec2(h.x*cos(wave)-h.y*sin(wave), h.x*sin(wave)+h.y*cos(wave));
    float shade = (handAt(h-vec2(-5.,9.)).a + handAt(h-vec2(-9.,15.)).a + handAt(h-vec2(-1.,15.)).a)/3.;
    color *= 1.-.26*shade;
    vec4 c4 = handAt(h);
    color = c4.rgb + color*(1.-c4.a);
  }
  gl_FragColor = vec4(color, 1.);
}`

export interface Portrait {
  draw(face: HTMLCanvasElement, motion: PortraitMotion): void
  destroy(): void
}

/** mipmap を使えるように、一辺が 2 の累乗の正方形に広げる */
function squared(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  if (context) context.imageSmoothingQuality = 'high'
  context?.drawImage(image, 0, 0, 256, 256)
  return canvas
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

  const names = [
    'base',
    'face',
    'hand',
    'view',
    'box',
    'handBox',
    'pivot',
    'shown',
    'yaw',
    'gaze'
  ] as const
  const amounts = [
    'roll',
    'breath',
    'lean',
    'smile',
    'jaw',
    'hair',
    'hop',
    'raise',
    'wave'
  ] as const
  const at = Object.fromEntries(
    [...names, ...amounts].map((name) => [name, gl.getUniformLocation(program, name)])
  )
  gl.activeTexture(gl.TEXTURE0)
  bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, parts.base)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.activeTexture(gl.TEXTURE1)
  bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
  gl.activeTexture(gl.TEXTURE2)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const hands = Object.fromEntries(
    (Object.keys(HANDS) as HandName[]).map((name) => {
      const texture = bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, squared(parts[name]))
      gl.generateMipmap(gl.TEXTURE_2D)
      return [name, texture]
    })
  )
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.uniform1i(at.base, 0)
  gl.uniform1i(at.hand, 2)
  gl.uniform1i(at.face, 1)
  gl.uniform4f(at.view, VIEW.x, VIEW.y, VIEW.size, VIEW.size)
  gl.uniform4f(at.box, FACE.x, FACE.y, FACE.w, FACE.h)

  return {
    draw(face, motion) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform1f(at.shown, motion.hand ? 1 : 0)
      if (motion.hand) {
        const { x, y, w, h, pivot } = HANDS[motion.hand]
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, hands[motion.hand])
        gl.uniform4f(at.handBox, x, y, w, h)
        gl.uniform2f(at.pivot, pivot[0], pivot[1])
      }
      gl.activeTexture(gl.TEXTURE1)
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
