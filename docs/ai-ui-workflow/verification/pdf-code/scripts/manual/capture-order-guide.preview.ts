import { chromium } from '@playwright/test';
import { captureWithAnnotations } from './highlight';

async function run() {
  const baseUrl = process.env.PREVIEW_URL;
  if (!baseUrl) {
    throw new Error('環境変数 PREVIEW_URL が設定されていません。');
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2, // Retina相当の高解像度出力
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });

  const page = await context.newPage();

  try {
    // 1. 一覧画面の表示（固定シードデータ表示用パラメータを付与）
    await page.goto(`${baseUrl}/orders?mode=manual`, { waitUntil: 'networkidle' });

    await captureWithAnnotations(page, 'docs/manual/images/01_order_list.png', [
      { locator: page.getByTestId('search-input'), stepNumber: 1 },
      { locator: page.getByTestId('create-order-button'), stepNumber: 2, badgePosition: 'top-right' },
    ]);

    // 2. 新規作成モーダルを開いて入力手順を撮影
    await page.getByTestId('create-order-button').click();
    await page.getByTestId('order-title-input').fill('2026年12月度 サーバー保守費用');

    await captureWithAnnotations(page, 'docs/manual/images/02_create_modal.png', [
      { locator: page.getByTestId('order-title-input'), stepNumber: 1 },
      { locator: page.getByTestId('submit-order-button'), stepNumber: 2 },
    ]);

    console.log('マニュアル用スクリーンショットの撮影が完了しました。');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
