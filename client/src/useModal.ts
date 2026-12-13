import { useEffect, type RefObject } from "react";

/**
 * Shared behaviour for full-screen dialogs: Escape closes, the page behind
 * doesn't scroll, and focus starts on `initialFocus`.
 */
export function useModal(onClose: () => void, initialFocus: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    initialFocus.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, initialFocus]);
}
