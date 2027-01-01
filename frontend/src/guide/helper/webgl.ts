/** シェーダーを組み立てる。組み立てられなければ null */
export function createProgram(
  gl: WebGLRenderingContext,
  vertex: string,
  fragment: string
): WebGLProgram | null {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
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
  return program
}

/** 新しいテクスチャを選び、端の色を伸ばす設定にする */
export function bindTexture(gl: WebGLRenderingContext, minFilter: number = gl.LINEAR) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

/** 使い終わった描画の場所を返す。交代をくり返しても、ブラウザの上限に届かないようにする */
export const releaseContext = (gl: WebGLRenderingContext) =>
  gl.getExtension('WEBGL_lose_context')?.loseContext()
