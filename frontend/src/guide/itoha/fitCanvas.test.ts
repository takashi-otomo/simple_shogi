import { fitCanvas } from './fitCanvas'
import { VIEW } from './mesh'

describe('fitCanvas', () => {
  const heightOf = (width: number) => Math.round((width * VIEW.h) / VIEW.w)

  it('必要な幅が canvas の初期値（300）と同じでも、高さを絵の比に合わせる', () => {
    const canvas = document.createElement('canvas')
    fitCanvas(canvas, 300)
    expect([canvas.width, canvas.height]).toEqual([300, heightOf(300)])
    expect(canvas.height).not.toBe(150)
  })

  it('ほかの幅でも、絵の比に合わせる', () => {
    const canvas = document.createElement('canvas')
    fitCanvas(canvas, 192)
    expect([canvas.width, canvas.height]).toEqual([192, heightOf(192)])
  })

  it('隠れていて幅が 0 のときは、変えない', () => {
    const canvas = document.createElement('canvas')
    fitCanvas(canvas, 0)
    expect([canvas.width, canvas.height]).toEqual([300, 150])
  })
})
