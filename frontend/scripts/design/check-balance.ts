/**
 * 人物の絵のつり合い（頭と体の大きさ）を測って、ほかの人物や設計と比べる。guide サービスで実行する。
 * 使い方: `npm run docs:balance -- <ストーリーの id> [measure-face.swift の結果の JSON]`
 *
 * 検査をするかどうかは、ストーリーごとに BALANCE で決める。
 * 三面図の頭身は、頭のてっぺん（毛・帽子を除く）とあごを人が読み、
 * docs/character-sheets/turnaround-marks.json に書くと測れる。
 */
import { access, readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StoryId } from '../../src/domain/cpu/character'
import { storyRoot } from './story-root'

/** つり合いを検査するか。アニメ調の絵は、頭の大きさも絵の個性なので検査しない */
export const BALANCE: Readonly<Record<StoryId, boolean>> = {
  komorebi: false,
  'girls-school': true,
  apartment: true
}

export interface Finding {
  readonly level: '直す' | '注意'
  readonly text: string
}
export interface Face {
  /** 顔の幅と、目からあごまでの長さ。画像の一辺を 1 とした割合 */
  readonly width: number
  readonly eyeToChin: number
}
export interface View {
  readonly top: number
  readonly foot: number
}
export interface Marks {
  /** 正面・側面・背面の順。画像の上からの位置（px） */
  readonly headTop: readonly number[]
  readonly chin: readonly number[]
}

/**
 * 写真の顔の大きさ（幅と、目からあごまでの相乗平均）の標準。文化祭の 37 人の中央値。
 * 利用者が「大きすぎる」と指摘した 2 人は、これより 11〜13% 大きかった
 */
export const FACE_SIZE = 0.235
const FACE_TOLERANCE = 0.1
const HEIGHT_TOLERANCE = 0.03
const HEAD_TOLERANCE = 0.05
const HEADS_TOLERANCE = 0.4
const VIEW_NAMES = ['正面', '側面', '背面']

const percent = (ratio: number, digits = 0) => `${(ratio * 100).toFixed(digits)}%`
const spread = (values: readonly number[]) =>
  (Math.max(...values) - Math.min(...values)) / Math.max(...values)

export function checkFaces(faces: Readonly<Record<string, Face>>): Finding[] {
  return Object.entries(faces).flatMap(([id, { width, eyeToChin }]): Finding[] => {
    const gap = Math.sqrt(width * eyeToChin) / FACE_SIZE - 1
    if (gap > FACE_TOLERANCE)
      return [{ level: '直す', text: `${id}: 顔が標準より ${percent(gap)} 大きい` }]
    if (gap < -FACE_TOLERANCE)
      return [
        {
          level: '注意',
          text: `${id}: 顔が標準より ${percent(-gap)} 小さい。余白を切り詰めるとそろう`
        }
      ]
    return []
  })
}

/** 何もない列で区切って、姿を左から取り出す。minWidth 以下の細い物は、姿とみなさない */
export function viewsOf(
  width: number,
  height: number,
  solid: (x: number, y: number) => boolean,
  minWidth = 30
): View[] {
  const views: View[] = []
  let start: number | undefined
  let top = height
  let foot = -1
  for (let x = 0; x <= width; x++) {
    let filled = false
    for (let y = 0; x < width && y < height; y++) {
      if (!solid(x, y)) continue
      filled = true
      top = Math.min(top, y)
      foot = Math.max(foot, y)
    }
    if (filled) start ??= x
    else if (start !== undefined) {
      if (x - start > minWidth) views.push({ top, foot })
      start = undefined
      top = height
      foot = -1
    }
  }
  return views
}

/** 設定シートの「体つき」に書いた頭身 */
export function headsOf(sheet: string): number | undefined {
  const found = /^\| 体つき \|.*?(?:([\d.]+) ?頭身|頭 ?([\d.]+) ?つ分)/m.exec(sheet)
  return found ? Number(found[1] ?? found[2]) : undefined
}

export function checkTurnaround(
  id: string,
  views: readonly View[],
  heads?: number,
  marks?: Marks
): Finding[] {
  const found: Finding[] = []
  if (views.length !== 3)
    found.push({
      level: '注意',
      text: `${id}: 姿を 3 つに分けられない（${views.length} つ）。目で測る`
    })
  const tall = views.length ? spread(views.map(({ top, foot }) => foot - top)) : 0
  if (tall > HEIGHT_TOLERANCE)
    found.push({ level: '直す', text: `${id}: 3 つの姿の背の高さが ${percent(tall, 1)} 違う` })
  if (!marks) {
    found.push({
      level: '注意',
      text: `${id}: 頭のてっぺんとあごの印がないので、頭身は測っていない`
    })
    return found
  }
  const headHeights = marks.chin.map((chin, i) => chin - marks.headTop[i])
  const uneven = spread(headHeights)
  if (uneven > HEAD_TOLERANCE)
    found.push({ level: '直す', text: `${id}: 頭の高さが、姿ごとに ${percent(uneven, 1)} 違う` })
  if (heads !== undefined && views.length === 3)
    views.forEach(({ foot }, i) => {
      const actual = (foot - marks.headTop[i]) / headHeights[i]
      if (Math.abs(actual - heads) > HEADS_TOLERANCE)
        found.push({
          level: '直す',
          text: `${id}: ${VIEW_NAMES[i]}が ${actual.toFixed(2)} 頭身（設計は ${heads}）`
        })
    })
  return found
}

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))

/** 検査するストーリーか。知らない id なら止める */
export function wantsBalance(story: string | undefined): story is StoryId {
  if (!story || !Object.hasOwn(BALANCE, story))
    throw new Error(
      `ストーリーの id を付ける（${Object.keys(BALANCE).join('・')}）: ${story ?? 'なし'}`
    )
  return BALANCE[story as StoryId]
}

/** 三面図のある人物を全員調べる */
async function turnarounds(story: StoryId): Promise<Finding[]> {
  const marks = JSON.parse(
    await readFile(root('docs/character-sheets/turnaround-marks.json'), 'utf8')
  ) as Partial<Record<StoryId, Record<string, Marks>>>
  const folder = `${storyRoot()}design/stories/${story}`
  const ids: string[] = []
  for (const id of (await readdir(folder)).sort())
    if (
      await access(`${folder}/${id}/turnaround.webp`).then(
        () => true,
        () => false
      )
    )
      ids.push(id)
  console.log(`三面図: ${ids.length} 人`)
  if (!ids.length) return []
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const found: Finding[] = []
    for (const id of ids) {
      const source = await readFile(`${folder}/${id}/turnaround.webp`, 'base64')
      // 背景（左上の色）と違う所を 1 にした表を、文字列で受け取る
      const { width, height, cells } = await page.evaluate(async (source) => {
        const image = new Image()
        image.src = `data:image/webp;base64,${source}`
        await image.decode()
        const { naturalWidth: width, naturalHeight: height } = image
        const context = Object.assign(document.createElement('canvas'), {
          width,
          height
        }).getContext('2d')!
        context.drawImage(image, 0, 0)
        const { data } = context.getImageData(0, 0, width, height)
        let cells = ''
        for (let i = 0; i < data.length; i += 4) {
          const gap = [0, 1, 2, 3].reduce((sum, k) => sum + Math.abs(data[i + k] - data[k]), 0)
          cells += gap > 40 ? '1' : '0'
        }
        return { width, height, cells }
      }, source)
      const views = viewsOf(width, height, (x, y) => cells[y * width + x] === '1')
      const sheet = await readFile(`${storyRoot()}docs/stories/${story}/${id}.md`, 'utf8')
      found.push(...checkTurnaround(id, views, headsOf(sheet), marks[story]?.[id]))
    }
    return found
  } finally {
    await browser.close()
  }
}

async function main() {
  const [story, faces] = process.argv.slice(2)
  if (!wantsBalance(story)) {
    console.log(`${story} は、つり合いを検査しない（check-balance.ts の BALANCE で決める）`)
    return
  }
  const found = [
    ...(faces
      ? checkFaces(JSON.parse(await readFile(resolve(faces), 'utf8')) as Record<string, Face>)
      : []),
    ...(await turnarounds(story))
  ]
  if (!faces) console.log('写真の顔: 測った結果の JSON がないので、調べていない')
  for (const { level, text } of found) console.log(`${level} ${text}`)
  const errors = found.filter(({ level }) => level === '直す').length
  console.log(`直す所は ${errors} 件、注意は ${found.length - errors} 件`)
  if (errors) process.exitCode = 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
