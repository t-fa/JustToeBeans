import { useCallback, useEffect, useRef } from "react";

/** How long to wait for a second tap before treating the first as a single tap. */
export const DOUBLE_TAP_MS = 250;

/**
 * Tells single taps/clicks from double ones. A single tap fires `onSingle`
 * only after DOUBLE_TAP_MS passes with no second tap; a double tap fires
 * `onDouble` at once and cancels the pending single.
 *
 * Timing is tracked by hand rather than with the dblclick event or
 * click.detail, because mobile browsers don't report double taps reliably.
 * Pair it with `touch-action: manipulation` so the browser doesn't zoom.
 */
export function useTapGestures(onSingle: () => void, onDouble: () => void) {
  const timer = useRef<number | null>(null);
  const handlers = useRef({ onSingle, onDouble });
  handlers.current = { onSingle, onDouble };

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
      handlers.current.onDouble();
      return;
    }
    timer.current = window.setTimeout(() => {
      timer.current = null;
      handlers.current.onSingle();
    }, DOUBLE_TAP_MS);
  }, []);
}
