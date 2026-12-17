import { useCallback, useState } from 'react';

export function useTooltip() {
  const [tip, setTip] = useState(null);
  const show = useCallback((event, lines) => {
    setTip({ x: event.clientX, y: event.clientY, lines: Array.isArray(lines) ? lines : [lines] });
  }, []);
  const hide = useCallback(() => setTip(null), []);
  return { tip, show, hide };
}
