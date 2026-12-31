import { VIEW } from './mesh'

/**
 * canvas の画素の数を、表示する幅に合わせる。
 * 初期値は 300×150 なので、幅だけを比べると、必要な幅がちょうど 300 のときに高さが合わない
 */
export function fitCanvas(canvas: HTMLCanvasElement, width: number) {
  const height = Math.round((width * VIEW.h) / VIEW.w)
  if (width <= 0 || (canvas.width === width && canvas.height === height)) return
  canvas.width = width
  canvas.height = height
}
