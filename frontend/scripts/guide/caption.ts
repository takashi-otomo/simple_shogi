/** 字幕（ナレーションの文）を動画に焼き込む: 見た目の定義、PNG の描画、盤の上への配置、表示する区間 */
import type { Browser } from 'playwright'
import { GUIDE_VIDEO_SIZE } from '../../src/guide/config'
import type { GuideVideo } from '../../src/guide/types'
import { TELOP_STYLE } from './telop'
import { subtitleCues } from './vtt'
import type { Manifest } from './video-manifest'

/**
 * 字幕の見た目。ここだけで定義する。YouTube の字幕に近づける:
 * 黒い半透明の背景に白い文字で、背景は行ごとに文字の幅だけ付ける
 */
export const CAPTION_STYLE = {
  fontFamily: TELOP_STYLE.fontFamily,
  background: 'rgba(8, 8, 8, 0.75)',
  color: '#ffffff',
  fontWeight: 500,
  fontSizePx: 26,
  lineHeight: 1.6,
  // 上下の余白は付けない。付けると上下の行の背景が重なり、そこだけ半透明が二重になって濃くなる
  padding: '0 8px',
  borderRadiusPx: 2
} as const

/**
 * 字幕の下端から、盤の上端（動画の座標）までの間隔（px）。
 * 盤まわりのリデザイン（#99）で盤が大きくなり盤の下に場所がなくなったため、字幕は盤の上
 * （後手の帯と状態の行の上）に重ねる。動画の下端はブラウザの操作バーに隠れるため、下には置かない
 */
export const CAPTION_GAP_PX = 8
/** 字幕の上端がこの高さ（動画の座標）より上に出てはならない。ヘッダーの下端 64px（1440 幅）を 1280 幅に直した値 */
export const CAPTION_TOP_LIMIT_PX = 57
/** 字幕の幅は、盤の幅より左右にこの分だけ広げる（長い文を 2 行に収めやすくするため） */
export const CAPTION_SIDE_EXTEND_PX = 32
/** 字幕の行数の上限。超えると文の途中の不自然な位置で改行され、読みにくくなる */
export const CAPTION_MAX_LINES = 2

/**
 * 字幕の見た目と配置の決まり。字幕のある動画では、これが変わると作り直す
 * （video-manifest の definitionHash・structureHash に入る）。計算を変えたら version を上げる
 */
export const CAPTION_DESIGN = {
  version: 5,
  style: CAPTION_STYLE,
  gapPx: CAPTION_GAP_PX,
  topLimitPx: CAPTION_TOP_LIMIT_PX,
  sideExtendPx: CAPTION_SIDE_EXTEND_PX,
  maxLines: CAPTION_MAX_LINES
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * 字幕 1 つを描く HTML。全体（#caption）は背景が透明で、幅は widthPx（盤の幅）。
 * 本文（#caption-text）は行内の要素にして、背景を行ごとに文字の幅だけ付ける。日本語は文節で改行する
 */
export function buildCaptionHtml(text: string, widthPx: number): string {
  const s = CAPTION_STYLE
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@700&display=swap" rel="stylesheet">
<style>
  html, body { margin: 0; background: transparent; }
  #caption {
    box-sizing: border-box;
    width: ${widthPx}px;
    color: ${s.color};
    font-family: ${s.fontFamily};
    font-weight: ${s.fontWeight};
    font-size: ${s.fontSizePx}px;
    line-height: ${s.lineHeight};
    text-align: center;
    word-break: auto-phrase;
    overflow-wrap: anywhere;
  }
  #caption-text {
    display: inline;
    padding: ${s.padding};
    border-radius: ${s.borderRadiusPx}px;
    background: ${s.background};
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
</style>
</head>
<body><div id="caption"><span id="caption-text">${escapeHtml(text)}</span></div></body>
</html>`
}

/** 字幕の幅（盤の幅 + 左右の広げ幅） */
export const captionWidth = (board: { width: number }) =>
  Math.round(board.width + CAPTION_SIDE_EXTEND_PX * 2)

/** 盤の上端から決まる、字幕の下端（動画の座標） */
export const captionBottom = (boardTop: number) => Math.round(boardTop - CAPTION_GAP_PX)

/** 録画中に測った盤（.board）の矩形のうち、字幕の配置に使う値（動画の座標） */
export interface CaptionBoard {
  x: number
  width: number
  top: number
}

/**
 * 字幕の PNG の左上の位置。x は盤の中央にそろえ、下端は「盤の上端 − CAPTION_GAP_PX」。
 * 上端が CAPTION_TOP_LIMIT_PX より上に出る（ヘッダーにかかる）ときはエラー。text はエラーに出す字幕の文
 */
export function captionPlacement(
  size: { width: number; height: number },
  board: CaptionBoard,
  text: string
): { x: number; y: number } {
  const lines = captionLineCount(size.height)
  if (lines > CAPTION_MAX_LINES) {
    throw new Error(
      `字幕「${text}」が ${lines} 行になります（${CAPTION_MAX_LINES} 行まで）。文を短くするか、2 つの手順に分けてください`
    )
  }
  const y = Math.round(captionBottom(board.top) - size.height)
  if (y < CAPTION_TOP_LIMIT_PX) {
    throw new Error(
      `字幕「${text}」の上端（${y}px）が ${CAPTION_TOP_LIMIT_PX}px より上に出ます（ヘッダーにかかります）。文を短くしてください`
    )
  }
  const x = Math.round(board.x + board.width / 2 - size.width / 2)
  return { x, y }
}

/** 字幕の高さ（px）から、行数を数える（背景の padding は行の高さの中に収まる） */
export function captionLineCount(heightPx: number): number {
  return Math.round(heightPx / (CAPTION_STYLE.fontSizePx * CAPTION_STYLE.lineHeight))
}

/**
 * 行ごとの背景（#caption-text の行ごとの矩形、上から順）が上下で重なっていないかを確かめる。
 * 重なると、その部分だけ半透明の背景が二重になって濃く見えるため、重なればエラー
 */
export function checkCaptionLineBoxes(lines: { top: number; bottom: number }[], text: string) {
  for (let i = 1; i < lines.length; i++) {
    const overlap = lines[i - 1].bottom - lines[i].top
    if (overlap > 0.5) {
      throw new Error(
        `字幕「${text}」の ${i} 行目と ${i + 1} 行目の背景が重なります（${overlap.toFixed(1)}px）。行間（CAPTION_STYLE.lineHeight）を広げてください`
      )
    }
  }
}

export interface CaptionInterval {
  text: string
  startSeconds: number
  endSeconds: number
}

/** 字幕ごとの表示区間。VTT（字幕トラック）を作るときと同じタイムラインから取る */
export function captionIntervals(
  video: GuideVideo,
  timeline: Manifest['timeline'],
  durationSeconds: number
): CaptionInterval[] {
  return subtitleCues(video, timeline, durationSeconds).map((cue) => ({
    text: cue.text,
    startSeconds: cue.start,
    endSeconds: cue.end
  }))
}

export interface CaptionImage {
  png: Buffer
  width: number
  height: number
}

/** Chromium で字幕を描き、背景が透明な PNG にする。幅は widthPx。描いた本文が text と違えばエラー */
export async function renderCaptionPng(
  browser: Browser,
  text: string,
  widthPx: number
): Promise<CaptionImage> {
  const width = Math.round(widthPx)
  const context = await browser.newContext({
    viewport: { width: GUIDE_VIDEO_SIZE.width, height: GUIDE_VIDEO_SIZE.height }
  })
  try {
    const page = await context.newPage()
    await page.setContent(buildCaptionHtml(text, width))
    await page.evaluate(() => document.fonts.ready)
    const caption = page.locator('#caption')
    const rendered = await caption.textContent()
    if (rendered !== text) {
      throw new Error(`字幕の文字が定義と違います（定義「${text}」、描画「${rendered}」）`)
    }
    const lines = await page
      .locator('#caption-text')
      .evaluate((element) =>
        Array.from(element.getClientRects()).map((r) => ({ top: r.top, bottom: r.bottom }))
      )
    checkCaptionLineBoxes(lines, text)
    const box = await caption.boundingBox()
    if (!box) throw new Error(`字幕「${text}」の大きさを測れません`)
    const png = await caption.screenshot({ omitBackground: true })
    return { png, width: Math.round(box.width), height: Math.round(box.height) }
  } finally {
    await context.close()
  }
}
