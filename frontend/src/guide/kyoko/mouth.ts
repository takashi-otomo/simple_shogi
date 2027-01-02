import { clamp, lerp } from '../helper/motion'
import { bindTexture, createProgram, releaseContext } from '../helper/webgl'
import { blendLips, LIP_LINES, LIPS, mapKeys, MOUTH_CENTER, SHAPES, type LipWeights } from './lips'
import { MOUTH, type KyokoParts } from './parts'

/** 網の列の数。唇の部分と、その左右 */
const LIP_COLUMNS = 40
const SIDE_COLUMNS = 6
const COLUMNS = LIP_COLUMNS + 1 + SIDE_COLUMNS * 2
/** 1 列の点の数。上の端・唇の 4 本の線・下の端 */
const ROWS = LIP_LINES.length + 2
/** 上下の唇にはさまれた帯。口の中だけ別に塗るので、最後に並べる */
const BANDS = [0, 1, 3, 4, 2]
/** もとの絵の 1 画素を、何画素で描くか */
const SCALE = 2

const VERTEX = `
attribute vec2 to, from; varying vec2 uv; uniform vec4 box;
void main(){ uv=(from-box.xy)/box.zw; vec2 n=(to-box.xy)/box.zw; gl_Position=vec4(n.x*2.-1.,1.-n.y*2.,0.,1.); }`
const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D tex; uniform float alpha;
void main(){ gl_FragColor=texture2D(tex,uv)*alpha; }`

type Lines = ReturnType<typeof blendLips>['lines']

/** 9 か所の高さをなめらかにつなぐ。口角のとなりは直線にして、とがった形を保つ */
function heightAt(values: readonly number[], position: number): number {
  const t = clamp(position, 0, 1) * 8
  const i = Math.min(7, Math.floor(t))
  const f = t - i
  const [b, c] = [values[i], values[i + 1]]
  if (i === 0 || i === 7) return lerp(b, c, f)
  const [a, d] = [values[i - 1], values[i + 2]]
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}

/** 唇の線に沿った網の点 */
function meshPoints(left: number, right: number, lines: Lines): Float32Array {
  const points: number[] = []
  const middle = MOUTH.y + MOUTH.h / 2 - 12
  const column = (x: number, heights: number[]) => {
    for (const y of [MOUTH.y, ...heights, MOUTH.y + MOUTH.h]) points.push(x, y)
  }
  const heights = (position: number) => LIP_LINES.map((name) => heightAt(lines[name], position))
  const side = (from: number, to: number, position: number, f: number) =>
    column(
      lerp(from, to, f),
      heights(position).map((y) => lerp(middle, y, f))
    )
  for (let i = 0; i < SIDE_COLUMNS; i++) side(MOUTH.x, left, 0, i / SIDE_COLUMNS)
  for (let i = 0; i <= LIP_COLUMNS; i++)
    column(lerp(left, right, i / LIP_COLUMNS), heights(i / LIP_COLUMNS))
  for (let i = SIDE_COLUMNS - 1; i >= 0; i--) side(MOUTH.x + MOUTH.w, right, 1, i / SIDE_COLUMNS)
  return new Float32Array(points)
}

export interface MouthPainter {
  canvas: HTMLCanvasElement
  paint(weights: LipWeights): void
  destroy(): void
}

/**
 * 口を描く仕組み。どの絵も、口角と唇の線を同じ所へ動かしてから混ぜるので、途中でも口は 1 つに見える。
 * 絵を透かして重ねるだけでは、口角の位置の差が残像になる。WebGL が使えなければ null
 */
export function createMouthPainter(parts: KyokoParts): MouthPainter | null {
  const canvas = document.createElement('canvas')
  canvas.width = MOUTH.w * SCALE
  canvas.height = MOUTH.h * SCALE
  const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true })
  const program = gl && createProgram(gl, VERTEX, FRAGMENT)
  if (!gl || !program) return null

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.clearColor(0, 0, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.uniform4f(gl.getUniformLocation(program, 'box'), MOUTH.x, MOUTH.y, MOUTH.w, MOUTH.h)
  const alpha = gl.getUniformLocation(program, 'alpha')
  const to = gl.getAttribLocation(program, 'to')
  const from = gl.getAttribLocation(program, 'from')
  gl.enableVertexAttribArray(to)
  gl.enableVertexAttribArray(from)

  const sources = SHAPES.map((shape) => {
    const points = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, points)
    gl.bufferData(gl.ARRAY_BUFFER, meshPoints(...LIPS[shape].x, LIPS[shape]), gl.STATIC_DRAW)
    const texture = bindTexture(gl)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, parts[shape])
    return { shape, points, texture }
  })
  const triangles = BANDS.flatMap((row) =>
    Array.from({ length: COLUMNS - 1 }, (_, i) => {
      const p = i * ROWS + row
      return [p, p + 1, p + ROWS, p + 1, p + ROWS + 1, p + ROWS]
    }).flat()
  )
  const perBand = triangles.length / BANDS.length
  const skin = perBand * (BANDS.length - 1)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW)
  const target = gl.createBuffer()

  return {
    canvas,
    paint(weights) {
      const { width, lines } = blendLips(weights)
      const { skinTint, innerTint } = tints(weights, lines.ib[4] - lines.it[4])
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.bindBuffer(gl.ARRAY_BUFFER, target)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        meshPoints(MOUTH_CENTER - width / 2, MOUTH_CENTER + width / 2, lines),
        gl.DYNAMIC_DRAW
      )
      gl.vertexAttribPointer(to, 2, gl.FLOAT, false, 0, 0)
      for (const { shape, points, texture } of sources) {
        if (skinTint[shape] < 0.002) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, points)
        gl.vertexAttribPointer(from, 2, gl.FLOAT, false, 0, 0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1f(alpha, skinTint[shape])
        gl.drawElements(gl.TRIANGLES, skin, gl.UNSIGNED_SHORT, 0)
        gl.uniform1f(alpha, innerTint[shape])
        gl.drawElements(gl.TRIANGLES, perBand, gl.UNSIGNED_SHORT, skin * 2)
      }
    },
    destroy: () => releaseContext(gl)
  }
}

/** 絵ごとの濃さ。唇のまわりと、口の中で分ける。gap は上下の唇の間 */
function tints(weights: LipWeights, gap: number) {
  const normalized = (values: LipWeights): LipWeights => {
    const sum = SHAPES.reduce((total, shape) => total + values[shape], 0)
    return mapKeys(SHAPES, (shape) => values[shape] / sum)
  }
  const skinTint = normalized(weights)
  // 「い」の歯は、大きく開くと縦に伸びて見えるので、その分は「え」の絵に任せる
  const teeth = skinTint.i * clamp((gap - 6) / 5, 0, 1)
  skinTint.i -= teeth
  skinTint.e += teeth
  // 口の中は、開いた口の絵だけから取る。閉じた口の絵を伸ばすと、唇のしわが縦すじに見える
  const opened = skinTint.a + skinTint.i + skinTint.e + skinTint.o > 0.05
  const shut = opened ? 1 - clamp((gap - 1) / 2.5, 0, 1) : 1
  const innerTint = normalized(
    mapKeys(SHAPES, (shape) => skinTint[shape] * (shape === 'n' || shape === 'u' ? shut : 1))
  )
  return { skinTint, innerTint }
}
