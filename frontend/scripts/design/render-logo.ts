/**
 * favicon（public/favicon.svg）から、Pencil のデザイン用のロゴ画像（design/images/logo.png）を書き出す。
 * Pencil は SVG を画像として読めないため PNG にする。ロゴの元は favicon.svg の 1 つだけで、
 * favicon を変えたらこのスクリプトを実行し直す（guide サービスで `npm run design:logo`）
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const LOGO_PNG_SIZE = 256

/** SVG を、指定の大きさで背景なしのページに置いた HTML */
export function logoHtml(svg: string, size: number) {
  const trimmed = svg.trim()
  if (!trimmed.startsWith('<svg ')) throw new Error('favicon.svg が SVG ではありません')
  const sized = trimmed.replace('<svg ', `<svg width="${size}" height="${size}" `)
  return `<!DOCTYPE html><html><body style="margin: 0; background: transparent">${sized}</body></html>`
}

async function main() {
  const { chromium } = await import('playwright')
  const svgPath = new URL('../../public/favicon.svg', import.meta.url)
  const outPath = fileURLToPath(new URL('../../../design/images/logo.png', import.meta.url))
  const svg = await readFile(svgPath, 'utf8')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: LOGO_PNG_SIZE, height: LOGO_PNG_SIZE }
    })
    await page.setContent(logoHtml(svg, LOGO_PNG_SIZE))
    await page.screenshot({ path: outPath, omitBackground: true })
    console.log(`書き出し ${outPath}`)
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
