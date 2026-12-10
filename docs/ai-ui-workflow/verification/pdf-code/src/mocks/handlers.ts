import { http, HttpResponse, delay } from 'msw';
import { manualSeedStore } from './manual-seeds';

export const manualHandlers = [
  // 一覧取得（固定シードデータを即座に返却）
  http.get('/api/orders', async () => {
    await delay(50); // スピナーが映り込まない程度の最小遅延
    return HttpResponse.json({
      items: manualSeedStore.getOrders(),
      total: manualSeedStore.getOrders().length,
    });
  }),

  // 新規登録（マニュアル手順で登録後の完了画面を撮影するため）
  http.post('/api/orders', async ({ request }) => {
    const body = (await request.json()) as {
      title: string;
      clientName: string;
      amount: number;
    };
    const created = manualSeedStore.addOrder({
      title: body.title,
      clientName: body.clientName || '株式会社サンプル商事',
      amount: body.amount || 500000,
      status: 'pending',
    });
    return HttpResponse.json(created, { status: 201 });
  }),
];
