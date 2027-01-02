/**
 * CPU の人物の絵（bust.webp）から、アプリで使う 2 種類を切り出す。
 * full は胸まで（56px 以上で使う）、face は顔だけ（40px 以下で使う）。
 * 元の絵か切り出す範囲を直したら実行し直す（guide サービスで `npm run design:avatars`）。
 * ストーリーの id を付けると、そのストーリーだけを切り出す（`npm run design:avatars -- apartment`）
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { StoryId } from '../../src/domain/cpu/character'
import type { KomorebiId } from '../../src/domain/cpu/stories/komorebi'
import { storyRoot, withSources } from './story-root'

/** 切り出す正方形。元の絵（1024px 四方）の左・上・一辺。負の値は余白を足す */
export type Crop = readonly [left: number, top: number, size: number]

/** 胸までの範囲。背景が透明な絵は、丸で切り抜いても耳や頭が欠けないよう、まわりに余白を足す */
const DRAWN: Crop = [-90, -150, 1204]
/** 写真は背景まで写っているので、余白を足さない（丸のふちに四角い境目が出るため） */
const PHOTO: Crop = [0, 0, 1024]
export const FULL_CROPS: Readonly<Record<StoryId, Crop>> = {
  komorebi: DRAWN,
  'girls-school': PHOTO,
  apartment: PHOTO
}

const KOMOREBI: Readonly<Record<KomorebiId, Crop>> = {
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
  chiyo: [80, -70, 860],
  chikusa: [90, 10, 840],
  seri: [90, -100, 920],
  takichi: [20, -60, 940],
  ibuki: [50, -80, 920],
  yomogi: [60, -10, 900],
  mizore: [85, -55, 840],
  ondrej: [125, -40, 770],
  kotetsu: [55, -15, 870],
  tsumugi: [20, 10, 970],
  maya: [50, -85, 870],
  genzou: [25, -50, 980],
  killa: [130, -25, 770],
  ritsu: [80, -60, 850],
  hasune: [55, -45, 910],
  towa: [145, -25, 800],
  shino: [65, -30, 840],
  oto: [110, -50, 800],
  ifeoma: [110, -10, 780]
}

const GIRLS_SCHOOL: Readonly<Record<string, Crop>> = {
  temari: [222, 34, 570],
  mahiro: [230, 81, 570],
  koko: [238, 89, 570],
  takuma: [226, 13, 570],
  tsugumi: [221, 75, 570],
  hana: [219, 50, 570],
  aoba: [207, 65, 590],
  minori: [229, 60, 570],
  noa: [229, 41, 570],
  shizuho: [248, 30, 540],
  ichika: [233, 73, 570],
  teppei: [202, 73, 570],
  wataru: [225, 15, 530],
  ruri: [222, 70, 600],
  anu: [245, 68, 570],
  sumire: [227, 48, 570],
  chikage: [195, 65, 640],
  lin: [249, 42, 570],
  fuyuko: [222, 41, 570],
  youko: [239, 97, 570],
  ayame: [239, 68, 570],
  hiroka: [218, 80, 570],
  sosuke: [238, 65, 570],
  saya: [240, 69, 570],
  natsume: [207, 90, 620],
  tomoka: [232, 0, 575],
  shiori: [241, 26, 570],
  minato: [238, 77, 570],
  fumino: [230, 61, 570],
  uta: [238, 90, 590],
  kanae: [220, 77, 570],
  yuzu: [228, 24, 570],
  reina: [182, 51, 570],
  kimie: [234, 88, 570],
  yuri: [268, 17, 570],
  suyon: [180, 75, 650],
  nagi: [229, 59, 570]
}

/** 顔だけの範囲。絵ができた人物から、ここに 1 行ずつ足す */
export const FACE_CROPS: Readonly<Record<StoryId, Readonly<Record<string, Crop>>>> = {
  komorebi: KOMOREBI,
  'girls-school': GIRLS_SCHOOL,
  apartment: { yoriko: [217, 0, 600] }
}

/** 元の絵の場所。こもれび町は、デザインのファイルから参照しているので、はじめの場所のまま */
export const sourceOf = (story: StoryId, id: string): string =>
  `design/${story === 'komorebi' ? 'characters' : `stories/${story}`}/${id}/bust.webp`

/** 切り出すストーリー。指定がなければ全部 */
export function storiesToCut(wanted: readonly string[]): StoryId[] {
  const all = Object.keys(FACE_CROPS) as StoryId[]
  const unknown = wanted.filter((id) => !all.some((story) => story === id))
  if (unknown.length)
    throw new Error(`知らないストーリー: ${unknown.join('、')}（${all.join('・')}）`)
  return wanted.length ? all.filter((story) => wanted.includes(story)) : all
}

/** 書き出す一辺。高精細の画面でもぼやけないよう、表示の 3 倍ほどにする */
const SIZES = { full: 192, face: 120 } as const

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))

async function main() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const from = storyRoot()
    const stories = withSources(
      storiesToCut(process.argv.slice(2)).map((id) => ({ id })),
      ({ id }) => Object.keys(FACE_CROPS[id]).some((who) => existsSync(from + sourceOf(id, who)))
    )
    const people = stories.flatMap(({ id: story }) =>
      Object.entries(FACE_CROPS[story]).map(([id, face]) => ({ story, id, face }))
    )
    for (const { story, id, face } of people) {
      await mkdir(root(`frontend/src/assets/characters/${story}`), { recursive: true })
      const source = await readFile(from + sourceOf(story, id), 'base64')
      for (const [kind, crop] of [
        ['full', FULL_CROPS[story]],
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
          root(`frontend/src/assets/characters/${story}/${id}-${kind}.webp`),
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
