"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HomeData } from "./home-data";
import { t } from "./i18n";

const REFRESH_MS = 5 * 60_000;

/** Lê /api/home (cache de 5 min do servidor) e relê a cada 5 min. */
export function useHomeData() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const loading = !data && !error;

  const load = useCallback(() => {
    fetch("/api/home")
      .then(async r => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message);
        setData(body);
        setError("");
      })
      .catch(err => setData(prev => {
        if (!prev) setError(err instanceof Error && err.message ? err.message : t("Falha ao carregar sorteios."));
        return prev;
      }));
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  return { data, error, loading, reload: load };
}

/** Relógio que atualiza a cada `ms` (para tirar da lista o sorteio que já começou). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Chama `onLow` (uma vez por queda) quando sobram menos de `min` sorteios futuros. */
export function useRefillWhenLow(count: number, min: number, hasData: boolean, onLow: () => void) {
  const last = useRef(count);
  useEffect(() => {
    if (hasData && count < last.current && count < min) onLow();
    last.current = count;
  }, [count, min, hasData, onLow]);
}
