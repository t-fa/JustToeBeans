import { useEffect, useState } from "react";
import type { BeanImage } from "./types";
import { ImageGrid } from "./ImageGrid";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; images: BeanImage[] };

export function App() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/images", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return res.json() as Promise<{ images: BeanImage[] }>;
      })
      .then(({ images }) => setState({ status: "ready", images }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => controller.abort();
  }, []);

  return (
    <>
      <header className="site-header">
        <h1>Just Toe Beans</h1>
        <p className="tagline">Strictly cat toe beans. Nothing else.</p>
      </header>
      <main>
        {state.status === "loading" && <p className="status">Loading beans…</p>}
        {state.status === "error" && (
          <p className="status error">Couldn't load images: {state.message}</p>
        )}
        {state.status === "ready" &&
          (state.images.length === 0 ? (
            <p className="status">No beans yet.</p>
          ) : (
            <ImageGrid images={state.images} />
          ))}
      </main>
    </>
  );
}
