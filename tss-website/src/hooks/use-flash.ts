import { useCallback, useEffect, useRef, useState } from "react";

// A confirmation that shows for `durationMs` after flash() - e.g. a
// "Zapisano" badge after a save. The clock is read in the timer, not
// during render, and the badge hides on time even if nothing re-renders.
export function useFlash(durationMs: number) {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = useCallback(() => {
    clearTimeout(timer.current);
    setVisible(true);
    timer.current = setTimeout(() => setVisible(false), durationMs);
  }, [durationMs]);

  return [visible, flash] as const;
}
