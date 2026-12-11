const STORAGE_KEY = '__APP_MANUAL_MOCK_MODE__';

export function isManualMockEnabledEnv(): boolean {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.NEXT_PUBLIC_ENABLE_MANUAL_MOCK === 'true'
  );
}

export function isManualMockMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isManualMockEnabledEnv()) return false;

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
