import { useEffect, useRef, useState } from 'react';

export async function requestJson<T>(
  url: string,
  signal: AbortSignal,
  payload?: object,
): Promise<T> {
  const options: RequestInit = { signal };
  if (payload !== undefined) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(payload);
  }

  const response = await fetch(url, options);
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (error?.code === 'CATALOG_PROVIDER_FAILURE') {
      throw new Error('Catalog service unavailable.');
    }
    throw new Error('The request could not be completed.');
  }
  return response.json();
}

// Only the latest lookup or analysis may update the current scan.
export function useScanRequest(api: string, setError: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  }

  async function run<T>(path: string, payload?: object): Promise<T | undefined> {
    request.current?.abort();
    const active = new AbortController();
    request.current = active;
    setBusy(true);
    setError('');
    try {
      const url = api.replace(/\/+$/, '') + path;
      const data = await requestJson<T>(url, active.signal, payload);
      if (!active.signal.aborted) return data;
    } catch (failure) {
      if (!active.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Connection failed.');
      }
    } finally {
      if (!active.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return { busy, run, cancel };
}
