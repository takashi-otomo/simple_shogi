// highlight.ts（PDF 無修正版）の境界条件を確認する
// 1) fullPage 撮影でページ下部（ビューポート外）の要素に注釈が付くか
// 2) ネイティブ <dialog>.showModal() の上に注釈が出るか
// 3) 撮影後にオーバーレイが除去されるか
import { chromium } from '@playwright/test';
// HIGHLIGHT_IMPL=reference で訂正版、未指定で PDF 版を検証する
const impl = process.env.HIGHLIGHT_IMPL === 'reference' ? '../../reference/scripts/manual/highlight' : '../pdf-code/scripts/manual/highlight';
const { captureWithAnnotations } = (await import(impl)) as typeof import('../pdf-code/scripts/manual/highlight');

const html = `<!doctype html><html lang="ja"><body style="margin:24px;font-family:sans-serif">
<button data-testid="top">上部ボタン</button>
<div style="height:1800px"></div>
<button data-testid="bottom">下部ボタン（y≈1850）</button>
<dialog id="d"><button data-testid="in-dialog">ダイアログ内ボタン</button></dialog>
<div id="fake-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:1000">
  <div style="margin:200px auto;width:300px;background:#fff;padding:24px"><button data-testid="in-div-modal">div モーダル内ボタン</button></div>
</div></body></html>`;

const out = process.argv[2] ?? 'output/checks';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html);

await captureWithAnnotations(page, `${out}/fullpage.png`, [
  { locator: page.getByTestId('top'), stepNumber: 1 },
  { locator: page.getByTestId('bottom'), stepNumber: 2 },
], { fullPage: true });
const left = await page.evaluate(() => !!document.getElementById('__manual_annotation_overlay__'));
console.log('overlay removed after capture:', !left);

await page.evaluate(() => (document.getElementById('d') as HTMLDialogElement).showModal());
await captureWithAnnotations(page, `${out}/native-dialog.png`, [{ locator: page.getByTestId('in-dialog'), stepNumber: 1 }]);
// native dialog 上に注釈が出たかは output/checks-*/native-dialog.png を目視で確認する
// 4) ネイティブ dialog 表示中に fullPage 撮影（スクロール位置が 0 以外の場合も含む）
await page.evaluate(() => window.scrollTo(0, 600));
await captureWithAnnotations(page, `${out}/native-dialog-fullpage.png`, [{ locator: page.getByTestId('in-dialog'), stepNumber: 1 }], { fullPage: true });
await page.evaluate(() => (document.getElementById('d') as HTMLDialogElement).close());

await page.evaluate(() => { document.getElementById('fake-modal')!.style.display = 'block'; });
await captureWithAnnotations(page, `${out}/div-modal.png`, [{ locator: page.getByTestId('in-div-modal'), stepNumber: 1 }]);
await browser.close();
console.log('done');
