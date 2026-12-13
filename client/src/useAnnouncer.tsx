import { useCallback, useState } from "react";

/**
 * Speaks short status messages to screen reader users ("Liked. 7 likes.")
 * through a visually hidden live region. Render `liveRegion` once, outside
 * anything that can become inert.
 */
export function useAnnouncer() {
  // The counter makes a repeated message count as new, so it's read again.
  const [message, setMessage] = useState({ text: "", n: 0 });

  const announce = useCallback((text: string) => {
    setMessage((m) => ({ text, n: m.n + 1 }));
  }, []);

  const liveRegion = (
    <div className="visually-hidden" role="status" aria-live="polite">
      <span key={message.n}>{message.text}</span>
    </div>
  );

  return { announce, liveRegion };
}
