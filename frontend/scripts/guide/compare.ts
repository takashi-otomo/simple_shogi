/**
 * 撮り直した画像が前の画像と「ほぼ同じ」かを調べる。
 * 文字の描き方（アンチエイリアス）は実行ごとにわずかに揺れるため、
 * 違う画素が少ないときは前の画像を残し、意味のない差分コミットを防ぐ。
 */
import { readFile } from 'node:fs/promises'
import type { Browser } from 'playwright'

/** これ以下の画素数の違いは描画の揺れとみなす（1440×900 の約 0.02%） */
export const NOISE_PIXELS = 300

/** 2 枚の PNG で色の違う画素の数を返す。大きさが違えば Number.MAX_SAFE_INTEGER */
export async function countDifferentPixels(
  browser: Browser,
  pathA: string,
  pathB: string
): Promise<number> {
  const toUrl = async (path: string) =>
    `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  const [urlA, urlB] = await Promise.all([toUrl(pathA), toUrl(pathB)])
  const page = await browser.newPage()
  try {
    // tsx の変換が関数に補助コードを足すとブラウザ側で動かないため、文字列で渡す
    return (await page.evaluate(`(async () => {
      const load = (src) => new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = src
      })
      const [a, b] = await Promise.all([load(${JSON.stringify(urlA)}), load(${JSON.stringify(urlB)})])
      if (a.width !== b.width || a.height !== b.height) return Number.MAX_SAFE_INTEGER
      const pixels = (image) => {
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      const dataA = pixels(a)
      const dataB = pixels(b)
      let count = 0
      for (let i = 0; i < dataA.length; i += 4) {
        if (dataA[i] !== dataB[i] || dataA[i + 1] !== dataB[i + 1] || dataA[i + 2] !== dataB[i + 2]) count++
      }
      return count
    })()`)) as number
  } finally {
    await page.close()
  }
}
