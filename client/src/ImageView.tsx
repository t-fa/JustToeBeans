import { useEffect, useRef, useState, type FormEvent } from "react";
import { fetchImage, postComment } from "./api";
import { HeartBurst } from "./HeartBurst";
import type { BeanComment, BeanImage, BeanImageDetail } from "./types";
import { useTapGestures } from "./useTapGestures";

const COMMENT_MAX_LENGTH = 1000;

interface Props {
  id: string;
  /** Changes made elsewhere in the app (likes, counts) layered over what we fetched. */
  patch: Partial<BeanImage> | undefined;
  onClose: () => void;
  onLikeChange: (image: BeanImage, liked: boolean) => void;
  onCommented: (image: BeanImage, comment: BeanComment) => void;
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; image: BeanImageDetail };

export function ImageView({ id, patch, onClose, onLikeChange, onCommented }: Props) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchImage(id, controller.signal)
      .then((image) => setState({ status: "ready", image }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : String(err);
        setState({ status: "error", message });
      });
    return () => controller.abort();
  }, [id]);

  // Close on Escape, keep the page behind from scrolling, start focus inside.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const image = state.status === "ready" ? { ...state.image, ...patch } : null;

  return (
    <div className="viewer-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="viewer" role="dialog" aria-modal="true" aria-label={image?.alt ?? "Image"}>
        <button ref={closeButton} type="button" className="viewer-close" onClick={onClose} aria-label="Close">
          ✕
        </button>

        {state.status === "loading" && <p className="status">Loading…</p>}
        {state.status === "error" && (
          <p className="status error">
            {state.message === "Not found." ? "This image isn't available." : `Couldn't load image: ${state.message}`}
          </p>
        )}
        {image && (
          <ViewerContent
            image={image}
            onLikeChange={onLikeChange}
            onCommented={(comment) => {
              setState((s) =>
                s.status === "ready" ? { ...s, image: { ...s.image, comments: [...s.image.comments, comment] } } : s,
              );
              onCommented(image, comment);
            }}
          />
        )}
      </div>
    </div>
  );
}

interface ContentProps {
  image: BeanImageDetail;
  onLikeChange: (image: BeanImage, liked: boolean) => void;
  onCommented: (comment: BeanComment) => void;
}

function ViewerContent({ image, onLikeChange, onCommented }: ContentProps) {
  const [burst, setBurst] = useState(0);
  const commentList = useRef<HTMLOListElement>(null);
  const commentCount = image.comments.length;
  const seenCount = useRef(commentCount);

  // When a comment is added, scroll it into view.
  useEffect(() => {
    if (commentCount > seenCount.current) {
      commentList.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    seenCount.current = commentCount;
  }, [commentCount]);

  // Keyboard shortcut: L likes or unlikes (except while typing a comment).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "l" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      onLikeChange(image, !image.likedByMe);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [image, onLikeChange]);
  // Double-tapping the big image likes it too; a single tap does nothing here.
  const handleImageTap = useTapGestures(
    () => {},
    () => {
      setBurst((n) => n + 1);
      if (!image.likedByMe) onLikeChange(image, true);
    },
  );

  return (
    <>
      <div className="viewer-image" onClick={handleImageTap}>
        <img src={image.url} alt={image.alt} draggable={false} />
        {burst > 0 && <HeartBurst key={burst} />}
      </div>

      <section className="viewer-panel">
        <div className="viewer-actions">
          <button
            type="button"
            className={`like-button${image.likedByMe ? " liked" : ""}`}
            aria-pressed={image.likedByMe}
            aria-keyshortcuts="L"
            title={image.likedByMe ? "Unlike (L)" : "Like (L)"}
            onClick={() => onLikeChange(image, !image.likedByMe)}
          >
            <span aria-hidden="true">{image.likedByMe ? "♥" : "♡"}</span> {image.likedByMe ? "Liked" : "Like"}
          </button>
          <span className="like-count">
            {image.likes} {image.likes === 1 ? "like" : "likes"}
          </span>
        </div>

        <h2 className="comments-heading">Comments</h2>
        {image.comments.length === 0 ? (
          <p className="no-comments">No comments yet. Say something nice about these beans.</p>
        ) : (
          <ol className="comments" ref={commentList}>
            {image.comments.map((c) => (
              <li key={c.id}>
                <span className="comment-author">{c.author}</span>
                <time dateTime={c.createdAt}>{formatWhen(c.createdAt)}</time>
                <p>{c.body}</p>
              </li>
            ))}
          </ol>
        )}

        <CommentForm imageId={image.id} onCommented={onCommented} />
      </section>
    </>
  );
}

function CommentForm({ imageId, onCommented }: { imageId: string; onCommented: (c: BeanComment) => void }) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      onCommented(await postComment(imageId, text));
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="comment-form" onSubmit={submit}>
      <label htmlFor="comment-body" className="visually-hidden">
        Add a comment
      </label>
      <textarea
        id="comment-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Add a comment…"
        maxLength={COMMENT_MAX_LENGTH}
        rows={2}
        onKeyDown={(e) => {
          // Enter sends; Shift+Enter adds a new line.
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <button type="submit" disabled={sending || !body.trim()}>
        {sending ? "Posting…" : "Post"}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function formatWhen(iso: string): string {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}
