import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { SHOT_FRAMES } from '../../src/guide/helper/shotFrames'

/** 8 ビット RGB・インターレースなしの PNG を読む（ガイドの画像はすべてこの形） */
function readPng(path: string) {
  const file = readFileSync(path)
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)]
  expect([...file.subarray(24, 29)]).toEqual([8, 2, 0, 0, 0])
  const chunks: Buffer[] = []
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at)
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT')
      chunks.push(file.subarray(at + 8, at + 8 + length))
    at += length + 12
  }
  const raw = inflateSync(Buffer.concat(chunks))
  const stride = width * 3
  const pixels = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i
      const left = i >= 3 ? pixels[at - 3] : 0
      const up = y > 0 ? pixels[at - stride] : 0
      const corner = i >= 3 && y > 0 ? pixels[at - stride - 3] : 0
      const p = left + up - corner
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)]
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner
      const guess = [0, left, up, (left + up) >> 1, paeth][filter]
      pixels[at] = raw[y * (stride + 1) + 1 + i] + guess
    }
  }
  return {
    width,
    height,
    isRed: (x: number, y: number) => {
      const at = y * stride + x * 3
      return pixels[at] > 225 && pixels[at + 1] < 90 && pixels[at + 2] < 90
    }
  }
}

describe('案内役が指す枠', () => {
  it.each(Object.entries(SHOT_FRAMES))('%s: 枠の四辺が、画像の赤枠と重なる', (id, frames) => {
    const image = readPng(`public/guide/images/${id}.png`)
    expect([image.width, image.height]).toEqual([1440, 900])
    for (const frame of frames) {
      const { x, y, width, height } = frame
      // 辺のまん中に丸数字が乗っていることがあるので、3 か所で見る
      const along = [0.25, 0.5, 0.75]
      const xs = along.map((at) => Math.round(x + width * at))
      const ys = along.map((at) => Math.round(y + height * at))
      // 画像を撮り直して枠が動いたら、shotFrames.ts を直す
      const near = [-3, -2, -1, 0, 1, 2, 3]
      const edges = {
        上: near.some((d) => xs.some((px) => image.isRed(px, y + d))),
        下: near.some((d) => xs.some((px) => image.isRed(px, y + height + d))),
        左: near.some((d) => ys.some((py) => image.isRed(x + d, py))),
        右: near.some((d) => ys.some((py) => image.isRed(x + width + d, py)))
      }
      expect(edges, JSON.stringify(frame)).toEqual({ 上: true, 下: true, 左: true, 右: true })
    }
  })
})
