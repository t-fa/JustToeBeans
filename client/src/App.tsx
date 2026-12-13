import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api";
import { ImageGrid } from "./ImageGrid";
import { ImageView } from "./ImageView";
import { PrivacyPage } from "./PrivacyPage";
import { useAnnouncer } from "./useAnnouncer";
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
  // The privacy notice is the only other page; it needs none of the grid state.
  if (window.location.pathname === "/privacy") {
    return (
      <>
        <SiteHeader />
        <main>
          <PrivacyPage />
        </main>
        <SiteFooter />
      </>
    );
  }
  return <Board />;
}

function SiteHeader({ inert }: { inert?: boolean }) {
  return (
    <header className="site-header" inert={inert}>
      <h1>
        <a href="/">Just Toe Beans</a>
      </h1>
      <p className="tagline">Strictly cat toe beans. Nothing else.</p>
    </header>
  );
}

function SiteFooter({ inert }: { inert?: boolean }) {
  return (
    <footer className="site-footer" inert={inert}>
      <a href="/privacy">Privacy</a>
      <span aria-hidden="true">·</span>
      <span>No ads, no tracking.</span>
    </footer>
  );
}

function Board() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [patches, setPatches] = useState<Patches>({});
  const { openId, open, close } = useImageRoute();
  const { announce, liveRegion } = useAnnouncer();

  // When the viewer closes, put keyboard focus back on the tile that opened
  // it, instead of dropping it at the top of the page.
  const lastOpenId = useRef(openId);
  useEffect(() => {
    if (openId) {
      lastOpenId.current = openId;
    } else if (lastOpenId.current) {
      const id = lastOpenId.current;
      lastOpenId.current = null;
      document.querySelector<HTMLElement>(`[data-image-id="${CSS.escape(id)}"]`)?.focus();
    }
  }, [openId]);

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
      const likes = image.likes + (liked ? 1 : -1);
      patch(image.id, { likedByMe: liked, likes });
      announce(`${liked ? "Liked" : "Unliked"}. ${likes} ${likes === 1 ? "like" : "likes"}.`);
      api.setLiked(image.id, liked).then(
        (server) => patch(image.id, server),
        () => {
          patch(image.id, { likedByMe: image.likedByMe, likes: image.likes });
          announce("Couldn't save your like. Please try again.");
        },
      );
    },
    [patch, announce],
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
      <SiteHeader inert={openId !== null} />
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
      <SiteFooter inert={openId !== null} />

      {openId && (
        <ImageView
          key={openId}
          id={openId}
          patch={patches[openId]}
          onClose={close}
          onLikeChange={changeLike}
          onCommented={(image) => {
            patch(image.id, { commentCount: image.commentCount + 1 });
            announce("Comment posted.");
          }}
        />
      )}
      {liveRegion}
    </>
  );
}
