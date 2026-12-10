import { chromium, Page } from '@playwright/test';
import { captureWithAnnotations } from './highlight';

interface OrderItem {
  id: string;
  orderNumber: string;
  title: string;
  clientName: string;
  amount: number;
  status: 'approved' | 'pending' | 'draft';
  createdAt: string;
}

/**
 * マニュアル撮影用の固定APIレスポンスを page.route() で設定
 */
async function setupManualApiMocks(page: Page) {
  const orders: OrderItem[] = [
    {
      id: 'ord-001',
      orderNumber: 'ORD-2026-0101',
      title: '基幹システム刷新 設計フェーズ',
      clientName: '株式会社北陸テック',
      amount: 2400000,
      status: 'approved',
      createdAt: '2026-12-01',
    },
    {
      id: 'ord-002',
      orderNumber: 'ORD-2026-0102',
      title: '社内ポータル UI/UX 改善支援',
      clientName: '越前マニュファクチャリング株式会社',
      amount: 980000,
      status: 'pending',
      createdAt: '2026-12-05',
    },
  ];

  // 受注一覧取得・新規登録APIのモック
  await page.route('**/api/orders', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: orders, total: orders.length }),
      });
      return;
    }

    if (method === 'POST') {
      const body = route.request().postDataJSON() as Partial<OrderItem>;
      const created: OrderItem = {
        id: `ord-00${orders.length + 1}`,
        orderNumber: `ORD-2026-010${orders.length + 1}`,
        title: body.title ?? '新規案件',
        clientName: body.clientName ?? '株式会社サンプル商事',
        amount: body.amount ?? 500000,
        status: 'pending',
        createdAt: '2026-12-10',
      };
      orders.unshift(created);

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
      return;
    }

    await route.continue();
  });
}

async function run() {
  const baseUrl = process.env.BASE_URL ?? 'http://localhost:3000';
  const browser = await chromium.launch({ headless: true });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });

  const page = await context.newPage();

  try {
    // 遷移前に API モックを登録
    await setupManualApiMocks(page);

    // 1. 一覧画面の撮影
    await page.goto(`${baseUrl}/orders`, { waitUntil: 'networkidle' });
    await captureWithAnnotations(page, 'docs/manual/images/orders/01_order_list.png', [
      { locator: page.getByTestId('search-input'), stepNumber: 1 },
      { locator: page.getByTestId('create-order-button'), stepNumber: 2, badgePosition: 'top-right' },
    ]);

    // 2. 新規作成モーダルの入力状態を撮影
    await page.getByTestId('create-order-button').click();
    await page.getByTestId('order-title-input').fill('2026年12月度 サーバー保守費用');

    await captureWithAnnotations(page, 'docs/manual/images/orders/02_create_modal.png', [
      { locator: page.getByTestId('order-title-input'), stepNumber: 1 },
      { locator: page.getByTestId('submit-order-button'), stepNumber: 2 },
    ]);

    // 3. 登録実行後の反映結果を撮影
    await page.getByTestId('submit-order-button').click();
    await page.waitForLoadState('networkidle');
    await captureWithAnnotations(page, 'docs/manual/images/orders/03_order_created.png', [
      { locator: page.getByTestId('order-row-ord-003'), stepNumber: 1 },
    ]);

    console.log('撮影完了: docs/manual/images/orders/');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
