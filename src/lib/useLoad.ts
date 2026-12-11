import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../data/api";

/**
 * Carrega dados com estados de carregando e erro. Recarrega quando `deps`
 * mudam; `reload()` busca de novo sem apagar o que já está na tela.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);
  const reload = useCallback(() => {
    const n = ++seq.current;
    setError(null);
    fnRef.current()
      .then((d) => n === seq.current && setData(d))
      .catch((e) => n === seq.current && setError(errorMessage(e)));
  }, []);
  useEffect(() => {
    setData(null);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, reload, setData };
}
