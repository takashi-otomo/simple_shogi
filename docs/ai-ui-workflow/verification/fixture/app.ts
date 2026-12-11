// 検証用クライアント。PDF の mode.ts / browser.v2.ts を無修正で使い、?mode=manual のときだけ MSW を起動する。
import { isManualMockMode } from '../pdf-code/src/mocks/mode';

declare const __MSW_START_OPTIONS__: Record<string, unknown>;

type Order = { id: string; orderNumber: string; title: string; clientName: string; amount: number };

async function load(): Promise<Order[]> {
  const res = await fetch('/api/orders');
  const json = await res.json();
  return json.items;
}

function render(orders: Order[]) {
  const root = document.getElementById('root')!;
  root.innerHTML = `
    <header>
      <input data-testid="search-input" placeholder="案件名で検索" />
      <button data-testid="create-order-button">新規作成</button>
    </header>
    <table><tbody>
      ${orders
        .map(
          (o) =>
            `<tr data-testid="order-row-${o.id}"><td>${o.orderNumber}</td><td>${o.title}</td><td>${o.clientName}</td><td>${o.amount.toLocaleString('ja-JP')}</td></tr>`,
        )
        .join('')}
    </tbody></table>
    <div id="spacer"></div>
    <button data-testid="footer-button">ページ下部のボタン</button>
    <dialog id="modal">
      <p>新規受注</p>
      <input data-testid="order-title-input" placeholder="案件名" />
      <button data-testid="submit-order-button">登録する</button>
    </dialog>`;
  const modal = document.getElementById('modal') as HTMLDialogElement;
  root.querySelector('[data-testid=create-order-button]')!.addEventListener('click', () => modal.showModal());
  root.querySelector('[data-testid=submit-order-button]')!.addEventListener('click', async () => {
    const title = (root.querySelector('[data-testid=order-title-input]') as HTMLInputElement).value;
    await fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) });
    modal.close();
    render(await load());
  });
}

async function boot() {
  const manual = isManualMockMode();
  (window as unknown as { __manual__: boolean }).__manual__ = manual;
  if (manual) {
    const { worker } = await import('../pdf-code/src/mocks/browser.v2');
    await worker.start(__MSW_START_OPTIONS__ as never);
  }
  render(await load());
}

boot();
