import { setupWorker } from 'msw/browser';
import { manualHandlers } from './handlers';

const STORAGE_KEY = '__APP_MANUAL_MOCK_MODE__';

/**
 * 現在のセッションがマニュアル撮影モードかどうかを判定する
 */
export function isManualMockMode(): boolean {
  if (typeof window === 'undefined') return false;

  // 本番環境では環境変数で明示的に許可しない限り無効化
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PUBLIC_ENABLE_MANUAL_MOCK !== 'true'
  ) {
    return false;
  }

  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode');

  if (modeParam === 'manual') {
    sessionStorage.setItem(STORAGE_KEY, 'true');
    return true;
  }
  if (modeParam === 'normal') {
    sessionStorage.removeItem(STORAGE_KEY);
    return false;
  }

  return sessionStorage.getItem(STORAGE_KEY) === 'true';
}

export const worker = setupWorker(...manualHandlers);
