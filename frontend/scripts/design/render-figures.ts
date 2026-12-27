/**
 * 文書の図（docs/images の下のフォルダーにある SVG すべて）を、同じ名前の PNG に書き出す。
 * 書体は見る人の環境で変わるため、アプリと同じ書体で描いた PNG を文書に載せる。
 * 元は SVG。図を直したら実行し直す（guide サービスで `npm run docs:figures`）
 */
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** アプリの index.html と同じ書体 */
const FONT_CSS =
  'https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@600;700;800&family=Zen+Kaku+Gothic+New:wght@400;500;700&display=block'

export function figureSize(svg: string) {
  const box = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)
  if (!box) throw new Error('SVG に viewBox="0 0 幅 高さ" がありません')
  return { width: Number(box[1]), height: Number(box[2]) }
}

/** root の下にある SVG の、root からの相対パス */
export async function figureFiles(root: string) {
  const files = await readdir(root, { recursive: true })
  return files.filter((file) => file.endsWith('.svg')).sort()
}

export function figureHtml(svg: string) {
  return `<!DOCTYPE html><html><head><link rel="stylesheet" href="${FONT_CSS}"></head><body style="margin: 0; background: transparent">${svg}</body></html>`
}

async function main() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 })
    const root = fileURLToPath(new URL('../../../docs/images/', import.meta.url))
    for (const file of await figureFiles(root)) {
      const svg = await readFile(root + file, 'utf8')
      await page.setViewportSize(figureSize(svg))
      await page.setContent(figureHtml(svg), { waitUntil: 'networkidle' })
      const loaded = await page.evaluate(async () => {
        await document.fonts.ready
        return [...document.fonts].some((font) => font.status === 'loaded')
      })
      if (!loaded) throw new Error(`${file}: 書体を読み込めませんでした`)
      await page.screenshot({
        path: root + file.replace(/\.svg$/, '.png'),
        omitBackground: true
      })
      console.log(`書き出し ${file}`)
    }
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error)
    process.exit(1)
  })
}
