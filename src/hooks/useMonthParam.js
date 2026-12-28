import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { currentMonthKey, shiftMonthKey } from '@/lib/format';

export function useMonthParam() {
  const [params, setParams] = useSearchParams();
  const month = params.get('m') || currentMonthKey();

  const setMonth = useCallback(
    (m) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (m === currentMonthKey()) next.delete('m');
        else next.set('m', m);
        return next;
      }, { replace: true });
    },
    [setParams]
  );

  const shift = useCallback((delta) => setMonth(shiftMonthKey(month, delta)), [month, setMonth]);

  return { month, setMonth, shift };
}