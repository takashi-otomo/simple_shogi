/**
 * 撮影スクリプトの訂正版テンプレート（受注管理の例）。
 *
 * - API モックは page.route() に集約（フロントエンド本体にモック分岐を入れない構成）
 * - BASE_URL が無ければ PREVIEW_URL、どちらも無ければ localhost:3000
 * - Vercel Deployment Protection 用のバイパスヘッダーは環境変数があるときだけ付与
 * - networkidle（Playwright 公式で DISCOURAGED）を使わず、画面要素の表示で待つ
 * - 日時を固定して、撮影ごとの差分（「今日」表示など）を防ぐ
 */
import { chromium, expect, type Page } from '@playwright/test';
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

const FEATURE = 'orders';
const OUT = `docs/manual/images/${FEATURE}`;

function seedOrders(): OrderItem[] {
  return [
    { id: 'ord-001', orderNumber: 'ORD-2026-0101', title: '基幹システム刷新 設計フェーズ', clientName: '株式会社北陸テック', amount: 2400000, status: 'approved', createdAt: '2026-12-01' },
    { id: 'ord-002', orderNumber: 'ORD-2026-0102', title: '社内ポータル UI/UX 改善支援', clientName: '越前マニュファクチャリング株式会社', amount: 980000, status: 'pending', createdAt: '2026-12-05' },
  ];
}

/** 連番を桁数固定で作る（PDF 版の `ord-00${n}` は 10 件目以降で桁が崩れる） */
const pad = (n: number, width: number) => String(n).padStart(width, '0');

async function setupManualApiMocks(page: Page) {
  const orders = seedOrders();
  // 正規表現にしてクエリ文字列付き（/api/orders?page=2 など）にもマッチさせる
  await page.route(/\/api\/orders(\?.*)?$/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({ json: { items: orders, total: orders.length } });
      return;
    }
    if (method === 'POST') {
      const body = (route.request().postDataJSON() ?? {}) as Partial<OrderItem>;
      const seq = orders.length + 1;
      const created: OrderItem = {
        id: `ord-${pad(seq, 3)}`,
        orderNumber: `ORD-2026-${pad(100 + seq, 4)}`,
        title: body.title ?? '新規案件',
        clientName: body.clientName ?? '株式会社サンプル商事',
        amount: body.amount ?? 500000,
        status: 'pending',
        createdAt: '2026-12-10',
      };
      orders.unshift(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    await route.fallback();
  });
}

async function run() {
  const baseUrl = process.env.BASE_URL ?? process.env.PREVIEW_URL ?? 'http://localhost:3000';
  const bypass = process.env.VERCEL_BYPASS_SECRET;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    extraHTTPHeaders: bypass ? { 'x-vercel-protection-bypass': bypass } : undefined,
  });
  const page = await context.newPage();

  try {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00+09:00'));
    await setupManualApiMocks(page);

    // 1. 一覧画面
    await page.goto(`${baseUrl}/${FEATURE}`);
    await expect(page.getByTestId('order-row-ord-001')).toBeVisible();
    await captureWithAnnotations(page, `${OUT}/01_order_list.png`, [
      { locator: page.getByTestId('search-input'), stepNumber: 1 },
      { locator: page.getByTestId('create-order-button'), stepNumber: 2, badgePosition: 'top-right' },
    ]);

    // 2. 新規作成モーダル
    await page.getByTestId('create-order-button').click();
    await page.getByTestId('order-title-input').fill('2026年12月度 サーバー保守費用');
    await captureWithAnnotations(page, `${OUT}/02_create_modal.png`, [
      { locator: page.getByTestId('order-title-input'), stepNumber: 1 },
      { locator: page.getByTestId('submit-order-button'), stepNumber: 2 },
    ]);

    // 3. 登録後（作成された行の ID は API 応答から取る）
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/orders') && r.request().method() === 'POST'),
      page.getByTestId('submit-order-button').click(),
    ]);
    const created = (await response.json()) as OrderItem;
    const row = page.getByTestId(`order-row-${created.id}`);
    await expect(row).toBeVisible();
    await captureWithAnnotations(page, `${OUT}/03_order_created.png`, [{ locator: row, stepNumber: 1 }]);

    console.log(`撮影完了: ${OUT}/`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
