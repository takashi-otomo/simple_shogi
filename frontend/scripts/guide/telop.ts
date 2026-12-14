/** テロップ（映像に焼き込む強調の文字）: 表示する区間の計算、見た目の定義、PNG の描画、配置 */
import type { Browser } from 'playwright'
import {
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
        position: step.telop.position ?? 'top',
        startSeconds: sorted[current].startMs / 1000,
        endSeconds: end ? end.startMs / 1000 : durationSeconds
      })
    }
  }
  return intervals
}

/** テロップの見た目。ここだけで定義する */
export const TELOP_STYLE = {
  background: 'rgba(32, 40, 72, 0.88)',
  color: '#fff',
  fontSizePx: 34,
  paddingPx: '14px 28px',
  borderRadiusPx: 12,
  letterSpacing: '0.04em',
  shadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
  fontFamily: "'Zen Kaku Gothic New', 'IPAGothic', 'Noto Sans JP', sans-serif"
} as const

/** 上のテロップの本体の、画面の上端からの距離（px） */
export const TELOP_TOP_PX = 48
/** 影が切れないよう、本体のまわりに取る透明な余白（px）。PNG はこの余白ごと撮る */
export const TELOP_SHADOW_PAD_PX = 24

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** テロップ 1 つを描く HTML。背景は透明で、#telop だけを撮る */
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
    display: inline-block;
    padding: ${s.paddingPx};
    border-radius: ${s.borderRadiusPx}px;
    background: ${s.background};
    color: ${s.color};
    font-family: ${s.fontFamily};
    font-weight: 700;
    font-size: ${s.fontSizePx}px;
    letter-spacing: ${s.letterSpacing};
    line-height: 1.4;
    white-space: nowrap;
    box-shadow: ${s.shadow};
  }
</style>
</head>
<body><div id="frame"><span id="telop">${escapeHtml(text)}</span></div></body>
</html>`
}

/**
 * 動画の画面（1280×800）の中での、テロップの PNG（影の余白を含む）の左上の位置。
 * 横は中央。top は本体の上端が TELOP_TOP_PX になるようにする。字幕の場所（下 2 割）は使わない
 */
export function telopPlacement(
  position: GuideVideoTelopPosition,
  size: { width: number; height: number }
): { x: number; y: number } {
  return {
    x: Math.round((GUIDE_VIDEO_SIZE.width - size.width) / 2),
    y:
      position === 'top'
        ? TELOP_TOP_PX - TELOP_SHADOW_PAD_PX
        : Math.round((GUIDE_VIDEO_SIZE.height - size.height) / 2)
  }
}

export interface TelopImage {
  png: Buffer
  width: number
  height: number
}

/** Chromium でテロップを描き、背景が透明な PNG にする。描いた文字が text と違えばエラー */
export async function renderTelopPng(browser: Browser, text: string): Promise<TelopImage> {
  const context = await browser.newContext({
    viewport: { width: GUIDE_VIDEO_SIZE.width, height: GUIDE_VIDEO_SIZE.height }
  })
  try {
    const page = await context.newPage()
    await page.setContent(buildTelopHtml(text))
    await page.evaluate(() => document.fonts.ready)
    const rendered = await page.locator('#telop').textContent()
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
