import type { Locator, Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface HighlightTarget {
  locator: Locator;
  stepNumber: number;
  /** バッジの表示位置（デフォルト: top-left） */
  badgePosition?: 'top-left' | 'top-right';
}

const OVERLAY_ID = '__manual_annotation_overlay__';

/**
 * 指定要素に赤枠と番号バッジを重ねて撮影し、撮影後に注釈を削除する。
 *
 * PDF 版からの変更点:
 * - ネイティブ <dialog>.showModal() などの top layer が開いているときは、
 *   注釈を popover として top layer に載せる（z-index では top layer を越えられないため）。
 * - 固定 150ms 待機の代わりに、Web フォントの読み込み完了と 2 フレームの描画を待つ。
 */
export async function captureWithAnnotations(
  page: Page,
  outputPath: string,
  targets: HighlightTarget[],
  options: { fullPage?: boolean } = {},
): Promise<void> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const boxes = [];
  for (const target of targets) {
    await target.locator.waitFor({ state: 'visible' });
    const box = await target.locator.boundingBox();
    if (!box) {
      throw new Error(`Step ${target.stepNumber} の対象要素の座標が取得できませんでした。`);
    }
    boxes.push({ ...box, stepNumber: target.stepNumber, badgePosition: target.badgePosition ?? 'top-left' });
  }

  await page.evaluate(
    ({ items, overlayId }) => {
      // モーダルダイアログ等が top layer にあるか
      const topLayerOpen = document.querySelector(':modal') !== null;

      const container = document.createElement('div');
      container.id = overlayId;
      Object.assign(container.style, {
        pointerEvents: 'none',
        zIndex: '2147483647',
        top: '0',
        left: '0',
        margin: '0',
        padding: '0',
        border: '0',
        background: 'transparent',
        overflow: 'visible',
      });
      if (topLayerOpen) {
        // top layer では position: fixed になるため、ビューポート座標のまま配置する
        container.setAttribute('popover', 'manual');
        Object.assign(container.style, { position: 'fixed', width: '100vw', height: '100vh', inset: '0' });
      } else {
        Object.assign(container.style, { position: 'absolute', width: '100%', height: '100%' });
      }

      const offsetX = topLayerOpen ? 0 : window.scrollX;
      const offsetY = topLayerOpen ? 0 : window.scrollY;
      const pad = 4;

      for (const item of items) {
        const rect = document.createElement('div');
        Object.assign(rect.style, {
          position: 'absolute',
          left: `${item.x + offsetX - pad}px`,
          top: `${item.y + offsetY - pad}px`,
          width: `${item.width + pad * 2}px`,
          height: `${item.height + pad * 2}px`,
          border: '3px solid #EF4444',
          borderRadius: '6px',
          boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.85)',
          boxSizing: 'border-box',
        });

        const badge = document.createElement('div');
        badge.textContent = String(item.stepNumber);
        Object.assign(badge.style, {
          position: 'absolute',
          top: '-14px',
          [item.badgePosition === 'top-right' ? 'right' : 'left']: '-14px',
          width: '26px',
          height: '26px',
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
          boxSizing: 'border-box',
        });

        rect.appendChild(badge);
        container.appendChild(rect);
      }

      document.body.appendChild(container);
      if (topLayerOpen) container.showPopover();
    },
    { items: boxes, overlayId: OVERLAY_ID },
  );

  // フォント読み込みと描画の確定を待つ
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });

  try {
    await page.screenshot({ path: outputPath, fullPage: options.fullPage ?? false, animations: 'disabled' });
  } finally {
    await page.evaluate((overlayId) => document.getElementById(overlayId)?.remove(), OVERLAY_ID);
  }
}
