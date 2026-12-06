import { useCallback, useEffect, useRef, useState } from "react";
import { describeApiError } from "../services/apiClient";

export type DataSource = "backend" | "demo";

export interface ApiDataState<T> {
  data: T;
  loading: boolean;
  error: string | null;
  source: DataSource;
  refresh: () => void;
}

export function useApiData<T>(
  loader: () => Promise<T>,
  fallback: T,
  enabled = true,
): ApiDataState<T> {
  const [data, setData] = useState<T>(fallback);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource>("backend");
  const [version, setVersion] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const current = ++requestId.current;
    let active = true;
    setLoading(true);
    setError(null);
    loader()
      .then((result) => {
        if (!active || current !== requestId.current) return;
        setData(result);
        setSource("backend");
      })
      .catch((err: unknown) => {
        if (!active || current !== requestId.current) return;
        setData(fallback);
        setSource("demo");
        setError(describeApiError(err));
      })
      .finally(() => {
        if (active && current === requestId.current) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loader, fallback, enabled, version]);

  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  return { data, loading, error, source, refresh };
}
