'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { isManualMockMode } from '@/mocks/browser.v1';

export function MockProvider({ children }: { children: ReactNode }) {
  // マニュアルモード対象外であれば初回から即座に描画可能
  const [isReady, setIsReady] = useState(() => !isManualMockMode());

  useEffect(() => {
    if (!isManualMockMode()) {
      setIsReady(true);
      return;
    }

    let isMounted = true;

    async function initMsw() {
      const { worker } = await import('@/mocks/browser.v1');
      await worker.start({
        // マニュアル定義外の静的アセットやフォントはそのまま通す
        onUnhandledRequest: 'bypass',
        serviceWorker: {
          url: '/mockServiceWorker.js',
        },
      });

      if (isMounted) {
        setIsReady(true);
      }
    }

    initMsw();

    return () => {
      isMounted = false;
    };
  }, []);

  if (!isReady) {
    return null;
  }

  return <>{children}</>;
}
