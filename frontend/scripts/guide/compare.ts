/**
 * 撮り直した画像が前の画像と「ほぼ同じ」かを調べる。
 * 文字の描き方（アンチエイリアス）は実行ごとにわずかに揺れるため、
 * 違う画素が少ないときは前の画像を残し、意味のない差分コミットを防ぐ。
 */
import { readFile } from 'node:fs/promises'
import type { Browser } from 'playwright'
import { REGION_COLS, REGION_ROWS } from './region'

/**
 * これ以下の画素数の違いは描画の揺れとみなす（1440×900 の約 0.008%）。
 * 記録にある最大の揺れは「馬」の字の周りの 50 画素。初めは 300 にしていたが、
 * 後手の王将の字を「王」から「玉」に変えたとき（188 画素）を揺れとして捨てたため下げた（2026-12-17）
 */
export const NOISE_PIXELS = 100
/**
 * R・G・B の差がこの値以下の画素は、違う画素として数えない。
 * ダイアログの背後の半透明の影は、実行ごとに色が 1〜2 段階揺れる。影は画面の広い範囲にかかるため、
 * 揺れだけで NOISE_PIXELS を大きく超える（2026-12-14 の CI で、静止画 6 枚が 3〜4 万画素の差で撮り直された）
 */
export const CHANNEL_TOLERANCE = 2

/** 2 枚の画像の比べた結果 */
export interface ImageComparison {
  /** 色の違う画素の数。大きさが違えば Number.MAX_SAFE_INTEGER */
  different: number
  /** 升目（REGION_COLS × REGION_ROWS、行ごと）ごとの違う画素の数。大きさが違えば null */
  cells: number[] | null
}

/** 2 枚の PNG で色の違う画素の数を返す（compareImages の数だけ） */
export async function countDifferentPixels(
  browser: Browser,
  pathA: string,
  pathB: string,
  tolerance = 0
): Promise<number> {
  return (await compareImages(browser, pathA, pathB, tolerance)).different
}

/**
 * 2 枚の PNG を比べ、色の違う画素の数と、升目ごとの数を返す。大きさが違えば Number.MAX_SAFE_INTEGER。
 * tolerance を指定すると、R・G・B のどれも差がその値以下の画素は数えない
 * （半透明の重なりは実行環境によって色が 1〜2 段階揺れるため）
 */
export async function compareImages(
  browser: Browser,
  pathA: string,
  pathB: string,
  tolerance = 0
): Promise<ImageComparison> {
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
      if (a.width !== b.width || a.height !== b.height) return { different: ${Number.MAX_SAFE_INTEGER}, cells: null }
      const cols = ${REGION_COLS}, rows = ${REGION_ROWS}
      const cells = new Array(cols * rows).fill(0)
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
        if (
          Math.abs(dataA[i] - dataB[i]) > ${tolerance} ||
          Math.abs(dataA[i + 1] - dataB[i + 1]) > ${tolerance} ||
          Math.abs(dataA[i + 2] - dataB[i + 2]) > ${tolerance}
        ) {
          count++
          const pixel = i / 4
          const x = pixel % a.width
          const y = Math.floor(pixel / a.width)
          cells[Math.min(rows - 1, Math.floor((y * rows) / a.height)) * cols + Math.min(cols - 1, Math.floor((x * cols) / a.width))]++
        }
      }
      return { different: count, cells }
    })()`)) as ImageComparison
  } finally {
    await page.close()
  }
}
