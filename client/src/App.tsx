import { useCallback, useEffect, useState } from "react";
import * as api from "./api";
import { ImageGrid } from "./ImageGrid";
import { ImageView } from "./ImageView";
import type { BeanImage } from "./types";
import { useImageRoute } from "./useImageRoute";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; images: BeanImage[] };

/**
 * Local changes per image id (like state, comment count). Layered over both
 * the grid and the image view so they always agree, even for an image opened
 * by link that isn't in the grid.
 */
type Patches = Record<string, Partial<BeanImage>>;

export function App() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [patches, setPatches] = useState<Patches>({});
  const { openId, open, close } = useImageRoute();

  useEffect(() => {
    const controller = new AbortController();
    api
      .fetchImages(controller.signal)
      .then((images) => setState({ status: "ready", images }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => controller.abort();
  }, []);

  const patch = useCallback((id: string, changes: Partial<BeanImage>) => {
    setPatches((p) => ({ ...p, [id]: { ...p[id], ...changes } }));
  }, []);

  /** Likes or unlikes at once, then settles on what the server says (or undoes it on failure). */
  const changeLike = useCallback(
    (image: BeanImage, liked: boolean) => {
      if (image.likedByMe === liked) return;
      patch(image.id, { likedByMe: liked, likes: image.likes + (liked ? 1 : -1) });
      api.setLiked(image.id, liked).then(
        (server) => patch(image.id, server),
        () => patch(image.id, { likedByMe: image.likedByMe, likes: image.likes }),
      );
    },
    [patch],
  );

  const images = state.status === "ready" ? state.images.map((i) => ({ ...i, ...patches[i.id] })) : [];
  const likeById = useCallback(
    (id: string) => {
      const image = images.find((i) => i.id === id);
      if (image) changeLike(image, true);
    },
    [images, changeLike],
  );

  return (
    <>
      {/* While an image is open, the page behind it can't be focused or read out. */}
      <header className="site-header" inert={openId !== null}>
        <h1>Just Toe Beans</h1>
        <p className="tagline">Strictly cat toe beans. Nothing else.</p>
      </header>
      <main inert={openId !== null}>
        {state.status === "loading" && <p className="status">Loading beans…</p>}
        {state.status === "error" && <p className="status error">Couldn't load images: {state.message}</p>}
        {state.status === "ready" &&
          (images.length === 0 ? (
            <p className="status">No beans yet.</p>
          ) : (
            <ImageGrid images={images} onOpen={open} onLike={likeById} />
          ))}
      </main>

      {openId && (
        <ImageView
          key={openId}
          id={openId}
          patch={patches[openId]}
          onClose={close}
          onLikeChange={changeLike}
          onCommented={(image) => patch(image.id, { commentCount: image.commentCount + 1 })}
        />
      )}
    </>
  );
}
