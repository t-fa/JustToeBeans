import { useCallback, useEffect, useState } from "react";

const IMAGE_PATH = /^\/i\/([0-9a-f-]{36})\/?$/i;

function imageIdFromPath(pathname: string): string | null {
  return IMAGE_PATH.exec(pathname)?.[1] ?? null;
}

/**
 * The open image, kept in the address bar as /i/<id> so it can be shared and
 * the back button closes it. The site has no other routes, so this uses the
 * history API directly instead of a router library.
 */
export function useImageRoute() {
  const [openId, setOpenId] = useState(() => imageIdFromPath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setOpenId(imageIdFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const open = useCallback((id: string) => {
    window.history.pushState({ openedFromGrid: true }, "", `/i/${id}`);
    setOpenId(id);
  }, []);

  const close = useCallback(() => {
    // Opened from the grid: go back, so Back afterwards doesn't reopen it.
    // Arrived by link: there's nothing to go back to on this site.
    if ((window.history.state as { openedFromGrid?: boolean } | null)?.openedFromGrid) {
      window.history.back();
    } else {
      window.history.replaceState(null, "", "/");
      setOpenId(null);
    }
  }, []);

  return { openId, open, close };
}
