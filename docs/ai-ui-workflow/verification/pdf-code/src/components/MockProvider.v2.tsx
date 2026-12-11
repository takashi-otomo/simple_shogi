'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { isManualMockEnabledEnv, isManualMockMode } from '@/mocks/mode';

export function MockProvider({ children }: { children: ReactNode }) {
  // 本番環境（モック無効）ならSSR・クライアントともに初期値 true で一致させる
  const [isReady, setIsReady] = useState(() => !isManualMockEnabledEnv());

  useEffect(() => {
    if (!isManualMockMode()) {
      setIsReady(true);
      return;
    }

    let isMounted = true;

    async function initMsw() {
      // browser.ts はここで初めて動的インポートする（SSR干渉を完全回避）
      const { worker } = await import('@/mocks/browser.v2');
      await worker.start({
        onUnhandledRequest: 'bypass',
        serviceWorker: { url: '/mockServiceWorker.js' },
      });
      if (isMounted) setIsReady(true);
    }

    initMsw();
    return () => {
      isMounted = false;
    };
  }, []);

  if (!isReady) return null;
  return <>{children}</>;
}
