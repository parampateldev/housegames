import { useEffect, useRef, useState } from 'react';

/**
 * Runs the host's automatic step (everyone has voted, a guess came in, ...)
 * one at a time. Pass the step while there is one to take, otherwise null.
 * A plain effect would fire again on every room change and apply the same
 * vote twice, or skip one that arrived while the last was still saving.
 */
export function useHostStep(step: (() => Promise<unknown>) | null): void {
  const busy = useRef(false);
  const [, rerun] = useState(0);
  useEffect(() => {
    if (busy.current || !step) return;
    busy.current = true;
    step()
      .catch(() => new Promise((resolve) => { setTimeout(resolve, 1000); }))
      .finally(() => { busy.current = false; rerun((n) => n + 1); });
  });
}
