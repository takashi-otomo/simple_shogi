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
import { layoutAnnotations, snapToWholeRows } from './annotation-layout'
import { checkAnnotationQuality, type AnnotationWarning, type TextBox } from './annotation-quality'

export interface Highlight {
  locator: Locator
  /** 丸数字に表示する番号 */
  label: number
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

/** 注釈を重ねて撮影し、注釈の見た目の警告（撮影は止めない）を返す */
export async function captureWithAnnotations(
  page: Page,
  highlights: Highlight[],
  path: string
): Promise<AnnotationWarning[]> {
  await mkdir(dirname(path), { recursive: true })
  // フォントの差し替えで要素がずれるため、座標を取る前に読み込みを待つ
  await waitForRender(page)

  const items = []
  for (const { locator, label } of highlights) {
    await locator.waitFor({ state: 'visible' })
    const box = await visibleBox(locator)
    if (!box) {
      throw new Error(`番号 ${label} の対象要素が画面に見えていません`)
    }
    items.push({ ...box, label })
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
  const warnings = checkAnnotationQuality(layout, viewport, texts)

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
    return warnings
  } finally {
    await page.evaluate((overlayId) => document.getElementById(overlayId)?.remove(), OVERLAY_ID)
  }
}
