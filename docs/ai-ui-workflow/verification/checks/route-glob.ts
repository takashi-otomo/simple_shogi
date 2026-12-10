// page.route('**/api/orders') がクエリ付き URL にマッチするかを確認する
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage();
const hits: string[] = [];
// Playwright は後に登録したルートを優先するため、汎用ルートを先に登録する
await page.route('**/*', (r) => r.fulfill({ body: '<html></html>', contentType: 'text/html' }));
await page.route('**/api/orders', (r) => { hits.push(r.request().url()); return r.fulfill({ json: { ok: true } }); });
await page.goto('http://example.invalid/');
for (const u of ['/api/orders', '/api/orders?page=2', '/api/orders/ord-001']) {
  const s = await page.evaluate((u) => fetch(u).then((r) => r.headers.get('content-type')), u);
  console.log(u.padEnd(24), hits.some((h) => h.endsWith(u)) ? 'モックにマッチ' : `マッチせず (${s})`);
}
await browser.close();
