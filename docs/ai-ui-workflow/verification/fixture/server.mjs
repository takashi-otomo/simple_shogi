// 検証用の最小アプリサーバー。/orders で画面、/api/orders で「本番相当」の API を返す。
// usage: node fixture/server.mjs <port> <bundle.js> <mockServiceWorker.js>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [port, bundlePath, swPath] = process.argv.slice(2);
const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
let realOrders = [
  { id: 'real-1', orderNumber: 'REAL-0001', title: '本番DBのデータ', clientName: '本番株式会社', amount: 1, status: 'draft', createdAt: '2020-01-01' },
];

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname === '/' || url.pathname === '/orders') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(html);
    }
    if (url.pathname === '/app.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(fs.readFileSync(path.resolve(bundlePath)));
    }
    if (url.pathname === '/mockServiceWorker.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(fs.readFileSync(path.resolve(swPath)));
    }
    if (url.pathname === '/api/orders') {
      if (req.method === 'POST') {
        let body = '';
        for await (const c of req) body += c;
        const b = JSON.parse(body || '{}');
        const created = { id: `real-${realOrders.length + 1}`, orderNumber: 'REAL-NEW', title: b.title, clientName: '本番株式会社', amount: 1, status: 'pending', createdAt: '2020-01-02' };
        realOrders = [created, ...realOrders];
        res.writeHead(201, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(created));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ items: realOrders, total: realOrders.length }));
    }
    res.writeHead(404);
    res.end('not found');
  })
  .listen(Number(port), () => console.log(`fixture listening on ${port}`));
