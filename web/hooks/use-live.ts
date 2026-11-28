'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Live<T> {
  data: T | null;
  /** True while the last attempt failed. The last good data stays on screen. */
  offline: boolean;
  /** True until the first answer arrives. */
  loading: boolean;
  /** Fetch now, e.g. right after sending a change. */
  refresh: () => Promise<void>;
  /** Put a fresher copy on screen straight away (the reply to a change). */
  set: (data: T) => void;
}

/**
 * Keeps a screen up to date with a server route, without the user refreshing.
 * Checks every `everyMs`, pauses while the tab is hidden, and keeps showing the
 * last good data if the server is briefly unreachable.
 */
export function useLive<T>(url: string | null, everyMs = 2000): Live<T> {
  const [data, setData] = useState<T | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!url) return;
    const mine = ++latest.current;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as T;
      // A slower, older answer must not overwrite a newer one.
      if (mine !== latest.current) return;
      setData(next);
      setOffline(false);
    } catch {
      if (mine === latest.current) setOffline(true);
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    setData(null);
    setLoading(true);
    if (!url) return;
    refresh();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, everyMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [url, everyMs, refresh]);

  const set = useCallback((next: T) => {
    latest.current += 1;
    setData(next);
    setOffline(false);
    setLoading(false);
  }, []);

  return { data, offline, loading, refresh, set };
}
