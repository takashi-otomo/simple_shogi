/**
 * ホーム画面のアイコン（public/icons）を、ロゴ（public/favicon.svg）から作る（#479）。
 * ロゴを直したら実行し直す（guide サービスで `npm run design:app-icons`）
 */
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

/** 駒の大きさは、アイコンの一辺に対する割合。maskable は端末が丸く切るので、小さめにする */
const ICONS = [
  { file: 'icon-192.png', size: 192, piece: 0.78 },
  { file: 'icon-512.png', size: 512, piece: 0.78 },
  { file: 'icon-maskable-512.png', size: 512, piece: 0.6 },
  { file: 'apple-touch-icon.png', size: 180, piece: 0.74 }
] as const

const root = fileURLToPath(new URL('../../public/', import.meta.url))
const logo = (await readFile(`${root}favicon.svg`)).toString('base64')
await mkdir(`${root}icons`, { recursive: true })
const browser = await chromium.launch()
for (const { file, size, piece } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  // 透明な所は iPhone で黒くなるので、地の色（tokens.css の --bg）で塗る
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:#eeefec"><img width="${size * piece}" height="${size * piece}" src="data:image/svg+xml;base64,${logo}">`
  )
  await page.locator('img').evaluate((img: HTMLImageElement) => img.decode())
  await page.screenshot({ path: `${root}icons/${file}` })
  await page.close()
}
await browser.close()
