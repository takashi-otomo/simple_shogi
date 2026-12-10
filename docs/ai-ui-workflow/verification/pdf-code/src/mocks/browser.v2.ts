// PDF p.13 矛盾④の訂正方針（mode 判定を mode.ts に分離し、browser.ts は Worker 定義のみ）に基づく形。
// PDF には訂正後 browser.ts の全文が掲載されていないため、v1 から isManualMockMode を除いたもの。
import { setupWorker } from 'msw/browser';
import { manualHandlers } from './handlers';

export const worker = setupWorker(...manualHandlers);
