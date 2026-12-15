/**
 * 指定した要素に赤枠と丸数字を重ねて撮影し、撮影後に注釈を取り除くヘルパー。
 * 元になるコード: docs/ai-ui-workflow/reference/scripts/manual/highlight.ts
 *
 * - ネイティブ <dialog>.showModal() などの top layer が開いているときは、
 *   注釈を popover として top layer に載せる（z-index では top layer を越えられないため）。
 * - 固定時間の待機はせず、Web フォントの読み込み完了と 2 フレームの描画を待つ。
 */
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Locator, Page } from 'playwright'
import { adjustUnneeded, reconcileAdjust, type AdjustRecord } from './annotation-adjust'
import type { CheckContext, TargetMeasure, TextBox } from './checks'
import {
  badgeCandidates,
  layoutAnnotations,
  snapToWholeRows,
  type AnnotationItem
} from './annotation-layout'
import type { GuideAnnotationAdjust, GuideBadgePosition } from '../../src/guide/types'

export interface Highlight {
  locator: Locator
  /** 丸数字に表示する番号 */
  label: number
  /** 手動調整（内容定義の adjust） */
  adjust?: GuideAnnotationAdjust
  /** 対象の名前に含まれるはずの文字（内容定義の expect）。層 2 の検査に使う */
  expect?: string
}

export interface AnnotationOptions {
  /** 画像の id（知らせの文に使う） */
  shotId: string
  /** 前回までの調整の記録（番号 → 記録） */
  lock: Record<string, AdjustRecord>
  /** 調整の記録を、今の要素の大きさで記録し直す */
  accept: boolean
  /** 丸数字の置き場所の候補を描いた確認用の画像の出力先 */
  candidatesPath?: string
}

export interface AnnotationResult {
  /** 検査に渡す測定値（層 4 の変化は撮影の後に足す） */
  context: Omit<CheckContext, 'change'>
  /** 調整の記録（調整のある注釈だけ。番号 → 記録） */
  lock: Record<string, AdjustRecord>
}

const OVERLAY_ID = '__guide_annotation_overlay__'

/** Web フォントの読み込みと描画の確定を待つ */
export async function waitForRender(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    )
  })
}

/**
 * 要素のうち、実際に見えている範囲（スクロールする欄と画面の外に出た部分を除いた矩形）を返す。
 * 欄より大きい要素（長い一覧など）に、欄の外まで赤枠がはみ出さないようにするため。
 * 欄で下が切れたときは、最後まで見えている行（子要素）の下端にそろえる。
 * 見えている部分がなければ null
 */
export async function visibleBox(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  const measured = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    let left = Math.max(rect.left, 0)
    let top = Math.max(rect.top, 0)
    let right = Math.min(rect.right, window.innerWidth)
    let bottom = Math.min(rect.bottom, window.innerHeight)
    for (let node = element.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const clip = node.getBoundingClientRect()
        left = Math.max(left, clip.left)
        top = Math.max(top, clip.top)
        right = Math.min(right, clip.right)
        bottom = Math.min(bottom, clip.bottom)
      }
    }
    if (right - left < 1 || bottom - top < 1) return null
    return {
      box: { x: left, y: top, width: right - left, height: bottom - top },
      bottomClipped: rect.bottom > bottom + 0.5,
      rows: Array.from(element.children).map((child) => {
        const r = child.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom }
      })
    }
  })
  return measured && snapToWholeRows(measured.box, measured.bottomClipped, measured.rows)
}

/**
 * 画面に見えている文字の矩形（行ごと）を集める。ダイアログが開いているときは、
 * 背後の文字は影で隠れているため、ダイアログの中の文字だけを対象にする
 */
export async function visibleTexts(page: Page): Promise<TextBox[]> {
  return page.evaluate(() => {
    // ネイティブの <dialog> と、aria-modal のダイアログ（このアプリの Dialog）の両方を見る
    const modals = document.querySelectorAll(':modal, [aria-modal="true"]')
    const root = modals.length > 0 ? modals[modals.length - 1] : document.body
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const boxes: { text: string; left: number; top: number; right: number; bottom: number }[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.textContent ?? ''
      const parent = node.parentElement
      if (!value.trim() || !parent) continue
      const style = getComputedStyle(parent)
      if (style.visibility === 'hidden' || Number(style.opacity) === 0) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const r of Array.from(range.getClientRects())) {
        const left = Math.max(r.left, 0)
        const top = Math.max(r.top, 0)
        const right = Math.min(r.right, window.innerWidth)
        const bottom = Math.min(r.bottom, window.innerHeight)
        if (right - left < 1 || bottom - top < 1) continue
        boxes.push({ text: value.trim(), left, top, right, bottom })
      }
    }
    return boxes
  })
}

/**
 * 注釈の対象を測る（層 2・3 の検査の入力）。注釈を描く前に呼ぶ。
 * アクセシブル名、見えている範囲の中心にある要素が対象の中か、大きさ、文字色と背景色を返す
 */
export async function measureTarget(
  locator: Locator,
  item: { x: number; y: number; width: number; height: number; label: number },
  expectText?: string
): Promise<TargetMeasure> {
  // ページの中では名前付きの関数を作らない（tsx が足す __name がページにないため）
  const measured = await locator.evaluate(
    (element, center) => {
      let name = element.getAttribute('aria-label') ?? ''
      if (!name) {
        const ids = (element.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)
        name = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
      }
      if (!name) name = element.getAttribute('alt') ?? ''
      if (!name) name = element.getAttribute('title') ?? ''
      if (!name) name = (element as HTMLElement).innerText ?? element.textContent ?? ''
      name = name.replace(/\s+/g, ' ').trim()

      const hit = document.elementFromPoint(center.x, center.y)
      const inside = hit !== null && element.contains(hit)
      let coveredBy = ''
      if (!inside) {
        if (hit === null) {
          coveredBy = '画面の外'
        } else {
          const label =
            hit.getAttribute('aria-label') ?? (hit.textContent ?? '').trim().slice(0, 20)
          const role = hit.getAttribute('role') ?? hit.tagName.toLowerCase()
          coveredBy = label ? `${role}「${label}」` : role
        }
      }

      let background = 'rgba(0, 0, 0, 0)'
      for (let node: Element | null = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor
        if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') {
          background = color
          break
        }
      }
      return {
        name,
        inside,
        coveredBy,
        textColor: getComputedStyle(element).color,
        background
      }
    },
    { x: item.x + item.width / 2, y: item.y + item.height / 2 }
  )
  return {
    label: item.label,
    name: measured.name,
    ...(expectText === undefined ? {} : { expect: expectText }),
    centerInside: measured.inside,
    ...(measured.inside ? {} : { coveredBy: measured.coveredBy }),
    width: item.width,
    height: item.height,
    textColor: measured.textColor,
    backgroundColor: measured.background
  }
}

/** 注釈を重ねて撮影し、検査に渡す測定値を返す（検査は撮影の後に runChecks で行う） */
export async function captureWithAnnotations(
  page: Page,
  highlights: Highlight[],
  path: string,
  options: AnnotationOptions
): Promise<AnnotationResult> {
  await mkdir(dirname(path), { recursive: true })
  // フォントの差し替えで要素がずれるため、座標を取る前に読み込みを待つ
  await waitForRender(page)

  const items: AnnotationItem[] = []
  const targets: TargetMeasure[] = []
  for (const { locator, label, adjust, expect } of highlights) {
    await locator.waitFor({ state: 'visible' })
    const box = await visibleBox(locator)
    if (!box) {
      throw new Error(`番号 ${label} の対象要素が画面に見えていません`)
    }
    const item = { ...box, label, adjust }
    items.push(item)
    targets.push(await measureTarget(locator, item, expect))
  }

  // 隣の注釈と重ならないよう、枠の余白と丸数字の角を決める（置けなければここで例外になり撮影を止める）
  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight
  }))
  // 注釈を描く前に文字の位置を測る（注釈の数字を文字として拾わないため）。丸数字はなるべく文字を避けて置く
  const texts = await visibleTexts(page)
  const layout = layoutAnnotations(items, viewport, texts)
  const { frames, badges } = layout
  // 手動調整の記録と見直しの知らせ（1 回だけ判定する。撮り直しはしない）
  const adjustResult: CheckContext['adjust'] = { stale: [], unneeded: [] }
  const lock: Record<string, AdjustRecord> = {}
  items.forEach((item, index) => {
    if (!item.adjust) return
    const key = String(item.label)
    const where = { shotId: options.shotId, label: item.label }
    const { record, warning } = reconcileAdjust(
      options.lock[key],
      item.adjust,
      item,
      where,
      options.accept
    )
    lock[key] = record
    if (warning) adjustResult.stale.push({ label: item.label, message: warning })
    if (adjustUnneeded(items, viewport, texts, index)) adjustResult.unneeded.push(item.label)
  })

  try {
    await page.evaluate(
      ({ frames, badges, overlayId }) => {
        const topLayerOpen = document.querySelector(':modal') !== null

        const container = document.createElement('div')
        container.id = overlayId
        Object.assign(container.style, {
          pointerEvents: 'none',
          zIndex: '2147483647',
          top: '0',
          left: '0',
          margin: '0',
          padding: '0',
          border: '0',
          background: 'transparent',
          overflow: 'visible'
        })
        if (topLayerOpen) {
          // top layer では position: fixed になるため、ビューポート座標のまま配置する
          container.setAttribute('popover', 'manual')
          Object.assign(container.style, {
            position: 'fixed',
            width: '100vw',
            height: '100vh',
            inset: '0'
          })
        } else {
          Object.assign(container.style, { position: 'absolute', width: '100%', height: '100%' })
        }

        const offsetX = topLayerOpen ? 0 : window.scrollX
        const offsetY = topLayerOpen ? 0 : window.scrollY

        frames.forEach((rect, index) => {
          const badgeRect = badges[index]

          const frame = document.createElement('div')
          Object.assign(frame.style, {
            position: 'absolute',
            left: `${rect.left + offsetX}px`,
            top: `${rect.top + offsetY}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            border: '3px solid #EF4444',
            borderRadius: '6px',
            boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.85)',
            boxSizing: 'border-box'
          })

          const badge = document.createElement('div')
          badge.textContent = String(rect.label)
          Object.assign(badge.style, {
            position: 'absolute',
            left: `${badgeRect.left + offsetX}px`,
            top: `${badgeRect.top + offsetY}px`,
            width: `${badgeRect.size}px`,
            height: `${badgeRect.size}px`,
            borderRadius: '9999px',
            backgroundColor: '#EF4444',
            color: '#FFFFFF',
            fontFamily: 'sans-serif',
            fontSize: '14px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
            border: '2px solid #FFFFFF',
            boxSizing: 'border-box'
          })

          container.append(frame, badge)
        })

        document.body.appendChild(container)
        if (topLayerOpen) container.showPopover()
      },
      { frames, badges, overlayId: OVERLAY_ID }
    )

    await waitForRender(page)
    await page.screenshot({ path, animations: 'disabled' })
    if (options.candidatesPath) {
      await writeCandidates(page, layout, items, viewport, texts, options.candidatesPath)
    }
    return {
      context: {
        shotId: options.shotId,
        viewport,
        items,
        layout,
        texts,
        targets,
        adjust: adjustResult
      },
      lock
    }
  } finally {
    await page.evaluate((overlayId) => document.getElementById(overlayId)?.remove(), OVERLAY_ID)
  }
}

const BADGE_CODES: Record<GuideBadgePosition, string> = {
  'top-left': 'TL',
  'top-right': 'TR',
  'bottom-left': 'BL',
  'bottom-right': 'BR',
  top: 'T',
  bottom: 'B',
  left: 'L',
  right: 'R'
}

/**
 * 確認用: 注釈ごとに、丸数字の 8 つの置き場所（置けない場所は灰色）と今の余白を描き、
 * その注釈の周りを切り出して `<出力先>-<番号>.png` に書き出す。人はこれを見て adjust の値を選ぶ。
 * 置けるかどうかは、実際の配置の検査（layoutAnnotations）で判定する
 */
async function writeCandidates(
  page: Page,
  layout: ReturnType<typeof layoutAnnotations>,
  items: AnnotationItem[],
  viewport: { width: number; height: number },
  texts: TextBox[],
  basePath: string
): Promise<void> {
  await mkdir(dirname(basePath), { recursive: true })
  for (const [index, frame] of layout.frames.entries()) {
    const item = items[index]
    const pads = {
      top: Math.round(item.y - frame.top),
      right: Math.round(frame.left + frame.width - (item.x + item.width)),
      bottom: Math.round(frame.top + frame.height - (item.y + item.height)),
      left: Math.round(item.x - frame.left)
    }
    const candidates = badgeCandidates(frame).map((c) => {
      const forced = items.map((it, i) =>
        i === index ? { ...it, adjust: { ...it.adjust, badge: c.name } } : it
      )
      let free = true
      try {
        layoutAnnotations(forced, viewport, texts)
      } catch {
        free = false
      }
      return { code: BADGE_CODES[c.name], name: c.name, x: c.x, y: c.y, free }
    })
    const freeNames = candidates.filter((c) => c.free).map((c) => `'${c.name}'`)
    // 今の丸数字に中心がいちばん近い候補（画面の端では位置を寄せるので、いちばん近いもの）
    const badge = layout.badges[index]
    const bx = badge.left + badge.size / 2
    const by = badge.top + badge.size / 2
    const current = candidates.reduce((a, b) =>
      Math.hypot(a.x - bx, a.y - by) <= Math.hypot(b.x - bx, b.y - by) ? a : b
    )
    const lines = [
      `番号 ${frame.label}  今の位置: '${current.name}'  置ける位置: ${freeNames.length > 0 ? freeNames.join(', ') : 'なし'}`,
      `今の余白: 上 ${pads.top}  右 ${pads.right}  下 ${pads.bottom}  左 ${pads.left}（px）`,
      candidates.map((c) => `${c.code}=${c.name}`).join('  ')
    ]
    const legendTop = frame.top + frame.height + 24
    const legendHeight = 84
    const legendLeft = Math.max(4, Math.min(frame.left, viewport.width - 424))
    // ページの中では名前付きの関数を使わない（tsx が足す __name がページにないため）
    await page.evaluate(
      ({ candidates, lines, legend, overlayId, size }) => {
        const container = document.getElementById(overlayId)
        if (!container) return
        const fixed = container.style.position === 'fixed'
        const offsetX = fixed ? 0 : window.scrollX
        const offsetY = fixed ? 0 : window.scrollY
        const layer = document.createElement('div')
        layer.id = `${overlayId}-candidates`
        for (const c of candidates) {
          const dot = document.createElement('div')
          dot.textContent = c.code
          Object.assign(dot.style, {
            position: 'absolute',
            left: `${c.x - size / 2 + offsetX}px`,
            top: `${c.y - size / 2 + offsetY}px`,
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: '9999px',
            border: '2px dashed #FFFFFF',
            boxSizing: 'border-box',
            background: c.free ? 'rgba(37, 99, 235, 0.9)' : 'rgba(107, 114, 128, 0.75)',
            color: '#FFFFFF',
            font: '700 10px/1 sans-serif',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          })
          layer.append(dot)
        }
        const box = document.createElement('div')
        box.textContent = lines.join('\n')
        Object.assign(box.style, {
          position: 'absolute',
          left: `${legend.left + offsetX}px`,
          top: `${legend.top + offsetY}px`,
          width: '420px',
          padding: '4px 8px',
          borderRadius: '6px',
          background: 'rgba(17, 24, 39, 0.9)',
          color: '#FFFFFF',
          font: '12px/1.5 sans-serif',
          whiteSpace: 'pre-wrap',
          boxSizing: 'border-box'
        })
        layer.append(box)
        container.append(layer)
      },
      {
        candidates,
        lines,
        legend: { left: legendLeft, top: legendTop },
        overlayId: OVERLAY_ID,
        size: 26
      }
    )
    await waitForRender(page)
    const left = Math.max(0, Math.min(frame.left, legendLeft) - 40)
    const top = Math.max(0, frame.top - 40)
    const right = Math.min(
      viewport.width,
      Math.max(frame.left + frame.width, legendLeft + 420) + 40
    )
    const bottom = Math.min(viewport.height, legendTop + legendHeight + 16)
    await page.screenshot({
      path: basePath.replace(/\.png$/, `-${frame.label}.png`),
      animations: 'disabled',
      clip: { x: left, y: top, width: right - left, height: bottom - top }
    })
    await page.evaluate((id) => document.getElementById(`${id}-candidates`)?.remove(), OVERLAY_ID)
  }
}
