import { Locator, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export interface HighlightTarget {
  locator: Locator;
  stepNumber: number;
  /** バッジの表示位置（デフォルト: top-left） */
  badgePosition?: 'top-left' | 'top-right';
}

/**
 * 指定要素に赤枠と番号バッジをオーバーレイ表示してスクリーンショットを撮影し、撮影後に注釈を削除する
 */
export async function captureWithAnnotations(
  page: Page,
  outputPath: string,
  targets: HighlightTarget[],
  options: { fullPage?: boolean } = {}
): Promise<void> {
  // 出力先ディレクトリが存在しない場合は作成
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  // 各要素の現在の表示位置とサイズを取得
  const boxes: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    stepNumber: number;
    badgePosition: 'top-left' | 'top-right';
  }> = [];

  for (const target of targets) {
    await target.locator.waitFor({ state: 'visible' });
    const box = await target.locator.boundingBox();
    if (!box) {
      throw new Error(`Step ${target.stepNumber} の対象要素の座標が取得できませんでした。`);
    }
    boxes.push({
      ...box,
      stepNumber: target.stepNumber,
      badgePosition: target.badgePosition ?? 'top-left',
    });
  }

  // スクロール量を考慮し、ページ全体座標で赤枠とバッジを描画
  await page.evaluate((items) => {
    const container = document.createElement('div');
    container.id = '__manual_annotation_overlay__';
    container.style.position = 'absolute';
    container.style.top = '0';
    container.style.left = '0';
    container.style.width = '100%';
    container.style.height = '100%';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '2147483647';

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const pad = 4; // 要素と赤枠の余白(px)

    for (const item of items) {
      // 赤枠ボックス
      const rect = document.createElement('div');
      rect.style.position = 'absolute';
      rect.style.left = `${item.x + scrollX - pad}px`;
      rect.style.top = `${item.y + scrollY - pad}px`;
      rect.style.width = `${item.width + pad * 2}px`;
      rect.style.height = `${item.height + pad * 2}px`;
      rect.style.border = '3px solid #EF4444';
      rect.style.borderRadius = '6px';
      rect.style.boxShadow = '0 0 0 2px rgba(255, 255, 255, 0.85)';
      rect.style.boxSizing = 'border-box';

      // 丸数字バッジ
      const badge = document.createElement('div');
      badge.textContent = String(item.stepNumber);
      badge.style.position = 'absolute';
      badge.style.top = '-14px';
      if (item.badgePosition === 'top-right') {
        badge.style.right = '-14px';
      } else {
        badge.style.left = '-14px';
      }
      badge.style.width = '26px';
      badge.style.height = '26px';
      badge.style.borderRadius = '9999px';
      badge.style.backgroundColor = '#EF4444';
      badge.style.color = '#FFFFFF';
      badge.style.fontFamily = 'sans-serif';
      badge.style.fontSize = '14px';
      badge.style.fontWeight = '700';
      badge.style.display = 'flex';
      badge.style.alignItems = 'center';
      badge.style.justifyContent = 'center';
      badge.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.3)';
      badge.style.border = '2px solid #FFFFFF';

      rect.appendChild(badge);
      container.appendChild(rect);
    }

    document.body.appendChild(container);
  }, boxes);

  // アニメーション完了を待ち、描画を安定させて撮影
  await page.waitForTimeout(150);
  await page.screenshot({
    path: outputPath,
    fullPage: options.fullPage ?? false,
    animations: 'disabled',
  });

  // 次の操作・撮影に影響しないようオーバーレイを削除
  await page.evaluate(() => {
    document.getElementById('__manual_annotation_overlay__')?.remove();
  });
}
