"use client";

import { useEffect, useState } from "react";

/**
 * localStorage-backed state. Mirrors the load/save pattern used by the
 * original simple todo app: read once on mount, then persist on every
 * change, guarded by isLoaded so we never clobber saved data with the
 * initial value before it has been read.
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        setValue(JSON.parse(saved) as T);
      }
    } catch {
      // localStorage が使えない/壊れている場合は初期値のまま
    } finally {
      setIsLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 保存できない場合は無視
    }
  }, [key, value, isLoaded]);

  return [value, setValue, isLoaded] as const;
}
