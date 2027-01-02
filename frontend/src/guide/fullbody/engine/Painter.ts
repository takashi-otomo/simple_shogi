import { bindTexture, createProgram, releaseContext } from '../../helper/webgl'
import type { View } from '../views'
import { smoothstep } from './geometry'
import type { Motion } from './Motion'
import type { Pictures } from './pictures'
import { MOUTHS, type Figure } from './types'

/** position は動かしたあと、rest は元の絵、shift は詰めた絵までのずれ */
const VERTEX = `
attribute vec2 position, rest, shift;
uniform vec4 view, face;
uniform vec2 size;
varying vec2 uv, onFace;
void main() {
  uv = (rest + shift) / size;
  onFace = (rest - face.xy) / face.zw;
  vec2 at = (position - view.xy) / view.zw;
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
}`
const FRAGMENT = `
precision mediump float;
varying vec2 uv, onFace;
uniform sampler2D parts, features;
void main() {
  vec4 color = texture2D(parts, uv);
  if (onFace.x > 0.0 && onFace.x < 1.0 && onFace.y > 0.0 && onFace.y < 1.0) {
    vec4 over = texture2D(features, onFace);
    color = vec4(over.rgb * color.a + color.rgb * (1.0 - over.a), color.a);
  }
  gl_FragColor = color;
}`

/** 目と口を描く絵の一辺 */
const FACE_PIXELS = 256
/** 顔でないパーツを、顔の範囲の外へ逃がす幅 */
const AWAY = 8192

/** 網と、目・口を描く */
export class Painter {
  private readonly features = document.createElement('canvas')
  private readonly ctx: CanvasRenderingContext2D
  private readonly half = document.createElement('canvas')

  /** WebGL が使えなければ null。絵は出ないが、せりふは読める */
  static create(canvas: HTMLCanvasElement, figure: Figure, pictures: Pictures): Painter | null {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true })
    const program = gl && createProgram(gl, VERTEX, FRAGMENT)
    return program ? new Painter(gl, program, figure, pictures) : null
  }

  private readonly positions: WebGLBuffer | null
  private readonly view: WebGLUniformLocation | null

  private constructor(
    private readonly gl: WebGLRenderingContext,
    program: WebGLProgram,
    private readonly figure: Figure,
    private readonly pictures: Pictures
  ) {
    this.features.width = this.features.height = FACE_PIXELS
    this.ctx = this.features.getContext('2d')!
    const { mesh, atlas } = pictures
    // 目と口は、顔のパーツだけに描く。ほかのパーツは、絵の引き方を変えずに、顔の範囲の外へ逃がす
    const rest = mesh.rest.slice()
    const shift = mesh.shift.slice()
    mesh.onFace.forEach((onFace, v) => {
      if (onFace) return
      rest[v * 2] -= AWAY
      shift[v * 2] += AWAY
    })
    const attribute = (name: string, data: Float32Array, usage: number) => {
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, usage)
      const location = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0)
      return buffer
    }
    attribute('rest', rest, gl.STATIC_DRAW)
    attribute('shift', shift, gl.STATIC_DRAW)
    this.positions = attribute('position', mesh.rest, gl.DYNAMIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW)

    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
    this.upload(atlas)
    gl.activeTexture(gl.TEXTURE1)
    bindTexture(gl, gl.LINEAR_MIPMAP_LINEAR)
    const uniform = (name: string) => gl.getUniformLocation(program, name)
    gl.uniform1i(uniform('parts'), 0)
    gl.uniform1i(uniform('features'), 1)
    gl.uniform2f(uniform('size'), atlas.width, atlas.height)
    gl.uniform4f(uniform('face'), ...figure.face.rect)
    this.view = uniform('view')
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
  }

  private upload(source: HTMLCanvasElement) {
    const { gl } = this
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  draw(positions: Float32Array, view: View, motion: Motion | null) {
    const { gl } = this
    this.drawFeatures(motion)
    this.upload(this.features)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    this.clear()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positions)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions)
    gl.uniform4f(this.view, ...view)
    gl.drawElements(gl.TRIANGLES, this.pictures.mesh.triangles.length, gl.UNSIGNED_SHORT, 0)
  }

  /** 前の画角で描いた絵を、残さない */
  clear() {
    this.gl.clear(this.gl.COLOR_BUFFER_BIT)
  }

  destroy() {
    releaseContext(this.gl)
  }

  /** 目と口の差し替えを、顔の範囲だけの小さな絵に描く。元の絵のままの所は、透明にする */
  private drawFeatures(motion: Motion | null) {
    const { ctx } = this
    const { rect, eyes, painted } = this.figure.face
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, FACE_PIXELS, FACE_PIXELS)
    if (!motion) return
    const [sx, sy] = [FACE_PIXELS / rect[2], FACE_PIXELS / rect[3]]
    ctx.setTransform(sx, 0, 0, sy, -rect[0] * sx, -rect[1] * sy)
    const put = (source: HTMLCanvasElement, x: number, y: number, alpha: number) => {
      if (alpha <= 0.02) return
      ctx.globalAlpha = Math.min(1, alpha)
      ctx.drawImage(source, x, y)
    }
    const smile = motion.smile.level
    // 深く前かがみになったら、目を伏せる
    const bowed = smoothstep(0.55, 0.9, motion.channels.bow ?? 0)
    const lid = smile > 0.5 ? 0 : Math.max(motion.blink.lid, bowed)
    eyes.forEach(([x, y], i) => {
      // まばたきは、半目をはさんで閉じる
      put(this.pictures.eyes.half[i], x, y, smoothstep(0, 0.35, lid))
      put(this.pictures.eyes.closed[i], x, y, smoothstep(0.4, 0.8, lid))
      put(this.pictures.eyes.joy[i], x, y, smoothstep(0, 0.8, smile))
    })
    const { levels, joyBefore } = motion.lips
    const [x, y] = painted.mouthBox
    // いちばん濃い口を、上に重ねる
    for (const mouth of [...MOUTHS].sort((a, b) => levels[a] - levels[b])) {
      if (levels[mouth] <= 0.02) continue
      const left = smoothstep(0, 0.85, levels[mouth])
      const right = smoothstep(0, 0.85, Math.min(levels[mouth], joyBefore))
      const picture = this.pictures.mouths[mouth]
      if (mouth === 'joy' && left - right > 0.02) put(this.lopsided(picture, left, right), x, y, 1)
      else put(picture, x, y, left)
    }
  }

  /** 左と右で濃さの違う口。笑い始めは、片方の口の端が先に上がる */
  private lopsided(picture: HTMLCanvasElement, left: number, right: number): HTMLCanvasElement {
    const { half } = this
    const { width, height } = picture
    half.width = width
    half.height = height
    const ctx = half.getContext('2d')!
    const fade = ctx.createLinearGradient(width * 0.3, 0, width * 0.7, 0)
    fade.addColorStop(0, `rgba(0,0,0,${left})`)
    fade.addColorStop(1, `rgba(0,0,0,${right})`)
    ctx.drawImage(picture, 0, 0)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, width, height)
    return half
  }
}
