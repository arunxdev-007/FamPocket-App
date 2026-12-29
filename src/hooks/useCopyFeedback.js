import { useEffect, useRef, useState } from 'react';

// A delayed clipboard response must never mark a different invitation as copied.
export function useCopyFeedback(scope) {
  const [state, setState] = useState('idle');
  const request = useRef(0);
  const timer = useRef();
  useEffect(() => {
    setState('idle');
    return () => {
      request.current++;
      clearTimeout(timer.current);
    };
  }, [scope]);

  async function copy(text) {
    if (!text || !scope) return;
    const id = ++request.current;
    clearTimeout(timer.current);
    setState('busy');
    try {
      await navigator.clipboard.writeText(text);
      if (request.current !== id) return;
      setState('done');
      timer.current = setTimeout(() => setState('idle'), 2000);
    } catch {
      if (request.current === id) setState('failed');
    }
  }
  return { copy, state };
}
