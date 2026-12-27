/**
 * CPU の人物の絵（design/characters/<id>/bust.webp）から、アプリで使う 2 種類を切り出す。
 * full は胸まで（56px 以上で使う）、face は顔だけ（40px 以下で使う）。
 * 元の絵か切り出す範囲を直したら実行し直す（guide サービスで `npm run design:avatars`）
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { KomorebiId } from '../../src/domain/cpu/stories/komorebi'

/** 切り出す正方形。元の絵（1024px 四方）の左・上・一辺。負の値は余白を足す */
export type Crop = readonly [left: number, top: number, size: number]

/** 丸で切り抜いても、耳や頭が欠けない範囲 */
export const FULL_CROP: Crop = [-90, -150, 1204]

/** 顔だけの範囲。人物を足すときは、ここに 1 行足す */
export const FACE_CROPS: Readonly<Record<KomorebiId, Crop>> = {
  fuuta: [80, -50, 860],
  nodoka: [90, -50, 880],
  kakurou: [90, -50, 860],
  kurumi: [150, -60, 830],
  nao: [60, -40, 910],
  iara: [90, -50, 880],
  ginta: [10, -90, 1000],
  furiko: [85, -20, 800],
  yagura: [82, -40, 780],
  kumakichi: [80, -70, 880],
  sylvie: [110, -110, 930],
  mimi: [100, -80, 880],
  boan: [80, -60, 860],
  kaname: [10, -110, 1000],
  daigo: [65, -60, 880],
  miharu: [90, -30, 870],
  nadide: [40, -100, 960],
  mujina: [70, -80, 900],
  chiyo: [80, -70, 860]
}

/** 書き出す一辺。高精細の画面でもぼやけないよう、表示の 3 倍ほどにする */
const SIZES = { full: 192, face: 120 } as const

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))

async function main() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    for (const [id, face] of Object.entries(FACE_CROPS)) {
      const source = await readFile(root(`design/characters/${id}/bust.webp`), 'base64')
      for (const [kind, crop] of [
        ['full', FULL_CROP],
        ['face', face]
      ] as const) {
        const webp = await page.evaluate(
          async ({ source, crop: [left, top, size], px }) => {
            const image = new Image()
            image.src = `data:image/webp;base64,${source}`
            await image.decode()
            const canvas = Object.assign(document.createElement('canvas'), {
              width: px,
              height: px
            })
            const context = canvas.getContext('2d')!
            context.imageSmoothingQuality = 'high'
            const scale = px / size
            context.drawImage(
              image,
              -left * scale,
              -top * scale,
              image.naturalWidth * scale,
              image.naturalHeight * scale
            )
            return canvas.toDataURL('image/webp', 0.9).split(',')[1]
          },
          { source, crop, px: SIZES[kind] }
        )
        await writeFile(
          root(`frontend/src/assets/characters/komorebi/${id}-${kind}.webp`),
          Buffer.from(webp, 'base64')
        )
        console.log(`書き出し ${id}-${kind}`)
      }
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
