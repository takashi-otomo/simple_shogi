/** テロップ（映像に焼き込む強調の文字）: 表示する区間の計算、見た目の定義、PNG の描画、配置 */
import type { Browser } from 'playwright'
import {
  GUIDE_TELOP_FADE_SECONDS,
  GUIDE_VIDEO_SIZE,
  type GuideVideo,
  type GuideVideoTelopPosition
} from '../../src/guide/types'
import type { TimelineStep } from './video-manifest'

export interface TelopInterval {
  text: string
  position: GuideVideoTelopPosition
  startSeconds: number
  endSeconds: number
}

/**
 * テロップごとの表示区間を返す。手順はチャプターをまたいで (chapter, index) 順に通しで数える。
 * 開始はテロップを付けた手順の startMs、終わりは steps 個あとの手順の startMs（なければ動画の長さ）
 */
export function telopIntervals(
  video: GuideVideo,
  timeline: TimelineStep[],
  durationSeconds: number
): TelopInterval[] {
  const sorted = [...timeline].sort((a, b) => a.chapter - b.chapter || a.index - b.index)
  const intervals: TelopInterval[] = []
  for (const [c, chapter] of video.chapters.entries()) {
    for (const [i, step] of chapter.steps.entries()) {
      const current = sorted.findIndex((s) => s.chapter === c && s.index === i)
      if (!step.telop) continue
      if (current < 0)
        throw new Error(`テロップの手順（${c + 1}-${i + 1}）がタイムラインにありません`)
      const end = sorted[current + (step.telop.steps ?? 1)]
      intervals.push({
        text: step.telop.text,
        position: step.telop.position ?? 'below-board',
        startSeconds: sorted[current].startMs / 1000,
        endSeconds: end ? end.startMs / 1000 : durationSeconds
      })
    }
  }
  return intervals
}

/** テロップの見た目。ここだけで定義する（左に札「▶ ガイド」、右に本文の 2 区画） */
export const TELOP_STYLE = {
  fontFamily: "'Zen Kaku Gothic New', 'IPAGothic', 'Noto Sans JP', sans-serif",
  navy: '#202848',
  lemon: '#FFE14D',
  borderPx: 3,
  borderRadiusPx: 12,
  shadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
  label: {
    text: '▶ ガイド',
    fontSizePx: 18,
    letterSpacing: '0.08em',
    paddingPx: '0 12px'
  },
  body: {
    fontSizePx: 26,
    letterSpacing: '0.04em',
    paddingPx: '8px 20px'
  }
} as const

/** 盤の下端（動画の座標）から、テロップ本体の上端までの間隔（px） */
export const TELOP_BOARD_GAP_PX = 12
/** 動画の下側は字幕の場所。テロップ本体の下端がこの高さ（動画の座標）を超えてはならない */
export const TELOP_SUBTITLE_TOP_PX = 690
/** 'below-board' のテロップ本体と、盤の左右の列との間に最低限あける余白（px） */
export const TELOP_SIDE_MARGIN_PX = 8
/** 影が切れないよう、本体のまわりに取る透明な余白（px）。PNG はこの余白ごと撮る */
export const TELOP_SHADOW_PAD_PX = 24

/**
 * テロップの見た目と配置の決まり。テロップのある動画では、これが変わると作り直す
 * （video-manifest の definitionHash・structureHash に入る）。テロップのない動画には影響しない
 */
export const TELOP_DESIGN = {
  style: TELOP_STYLE,
  boardGapPx: TELOP_BOARD_GAP_PX,
  subtitleTopPx: TELOP_SUBTITLE_TOP_PX,
  sideMarginPx: TELOP_SIDE_MARGIN_PX,
  shadowPadPx: TELOP_SHADOW_PAD_PX,
  fadeSeconds: GUIDE_TELOP_FADE_SECONDS
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** テロップ 1 つを描く HTML。背景は透明で、#frame（影の余白つき）を撮る。本文は #telop-text */
export function buildTelopHtml(text: string): string {
  const s = TELOP_STYLE
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@700&display=swap" rel="stylesheet">
<style>
  html, body { margin: 0; background: transparent; }
  #frame { display: inline-block; padding: ${TELOP_SHADOW_PAD_PX}px; }
  #telop {
    display: flex;
    align-items: stretch;
    border: ${s.borderPx}px solid ${s.navy};
    border-radius: ${s.borderRadiusPx}px;
    overflow: hidden;
    font-family: ${s.fontFamily};
    font-weight: 700;
    line-height: 1.4;
    white-space: nowrap;
    box-shadow: ${s.shadow};
  }
  #telop-label {
    display: flex;
    align-items: center;
    padding: ${s.label.paddingPx};
    background: ${s.navy};
    color: ${s.lemon};
    font-size: ${s.label.fontSizePx}px;
    letter-spacing: ${s.label.letterSpacing};
  }
  #telop-text {
    padding: ${s.body.paddingPx};
    background: ${s.lemon};
    color: ${s.navy};
    font-size: ${s.body.fontSizePx}px;
    letter-spacing: ${s.body.letterSpacing};
  }
</style>
</head>
<body><div id="frame"><div id="telop"><span id="telop-label">${escapeHtml(s.label.text)}</span><span id="telop-text">${escapeHtml(text)}</span></div></div></body>
</html>`
}

/** 動画の座標での矩形 */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * 動画の画面（1280×800）の中での、テロップの PNG（影の余白を含む）の左上の位置。
 * 横は中央。'below-board' は本体の上端を「盤の下端 + TELOP_BOARD_GAP_PX」に、'middle' は縦の中央にする。
 * 本体の下端が字幕の場所（TELOP_SUBTITLE_TOP_PX 以下）に入るときはエラー。
 * 'below-board' では、本体が盤の左右の列（sides。動画の座標。左のものを先に数えて「左の列」「右の列」）と重なってもエラー。
 * boardBottom は動画の座標での盤の下端（'below-board' に必要）、text はエラーに出すテロップの文
 */
export function telopPlacement(
  position: GuideVideoTelopPosition,
  size: { width: number; height: number },
  options: { boardBottom?: number; sides?: Rect[]; text?: string } = {}
): { x: number; y: number } {
  const label = options.text ? `テロップ「${options.text}」` : 'テロップ'
  let y: number
  if (position === 'below-board') {
    if (options.boardBottom === undefined) {
      throw new Error(`${label}を盤の下に置くには、盤の下端の位置が必要です`)
    }
    y = Math.round(options.boardBottom + TELOP_BOARD_GAP_PX) - TELOP_SHADOW_PAD_PX
  } else {
    y = Math.round((GUIDE_VIDEO_SIZE.height - size.height) / 2)
  }
  const bodyBottom = y + size.height - TELOP_SHADOW_PAD_PX
  if (bodyBottom > TELOP_SUBTITLE_TOP_PX) {
    throw new Error(
      `${label}の下端（${bodyBottom}px）が字幕の場所（${TELOP_SUBTITLE_TOP_PX}px より下）にかかります。位置を変えてください`
    )
  }
  const x = Math.round((GUIDE_VIDEO_SIZE.width - size.width) / 2)
  if (position === 'below-board') {
    const body = {
      x: x + TELOP_SHADOW_PAD_PX,
      y: y + TELOP_SHADOW_PAD_PX,
      width: size.width - 2 * TELOP_SHADOW_PAD_PX,
      height: size.height - 2 * TELOP_SHADOW_PAD_PX
    }
    const sides = [...(options.sides ?? [])].sort((a, b) => a.x - b.x)
    for (const [n, side] of sides.entries()) {
      // 横は余白の分だけ列を広げて判定する
      const overlaps =
        body.x < side.x + side.width + TELOP_SIDE_MARGIN_PX &&
        side.x - TELOP_SIDE_MARGIN_PX < body.x + body.width &&
        body.y < side.y + side.height &&
        side.y < body.y + body.height
      if (overlaps) {
        const name = sides.length === 2 ? (n === 0 ? '左の列' : '右の列') : `${n + 1} 番目の列`
        throw new Error(
          `${label}（幅 ${body.width}px）が盤の${name}（x ${Math.round(side.x)}〜${Math.round(side.x + side.width)}px）と重なるか、${TELOP_SIDE_MARGIN_PX}px より近づきます。文を短くしてください`
        )
      }
    }
  }
  return { x, y }
}

export interface TelopImage {
  png: Buffer
  width: number
  height: number
}

/** Chromium でテロップを描き、背景が透明な PNG にする。描いた本文が text と違えばエラー */
export async function renderTelopPng(browser: Browser, text: string): Promise<TelopImage> {
  const context = await browser.newContext({
    viewport: { width: GUIDE_VIDEO_SIZE.width, height: GUIDE_VIDEO_SIZE.height }
  })
  try {
    const page = await context.newPage()
    await page.setContent(buildTelopHtml(text))
    await page.evaluate(() => document.fonts.ready)
    // 札（▶ ガイド）は含めず、本文の区画だけを定義の text と照らす
    const rendered = await page.locator('#telop-text').textContent()
    if (rendered !== text) {
      throw new Error(`テロップの文字が定義と違います（定義「${text}」、描画「${rendered}」）`)
    }
    // 影まで入るよう、余白付きの枠ごと撮る
    const frame = page.locator('#frame')
    const box = await frame.boundingBox()
    if (!box) throw new Error(`テロップ「${text}」の大きさを測れません`)
    const png = await frame.screenshot({ omitBackground: true })
    return { png, width: Math.round(box.width), height: Math.round(box.height) }
  } finally {
    await context.close()
  }
}
