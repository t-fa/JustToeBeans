import { useState } from "react";
import { HeartBurst } from "./HeartBurst";
import type { BeanImage } from "./types";
import { useTapGestures } from "./useTapGestures";

interface Props {
  image: BeanImage;
  onOpen: (id: string) => void;
  /** Double-tap only ever likes; unliking is done from the image view. */
  onLike: (id: string) => void;
}

export function ImageTile({ image, onOpen, onLike }: Props) {
  // Bumped on every double tap so the heart animation replays.
  const [burst, setBurst] = useState(0);

  const handleTap = useTapGestures(
    () => onOpen(image.id),
    () => {
      setBurst((n) => n + 1);
      if (!image.likedByMe) onLike(image.id);
    },
  );

  return (
    <li className="tile">
      <button
        type="button"
        className="tile-button"
        data-image-id={image.id}
        onClick={handleTap}
        aria-label={`Open ${image.alt}. Double-tap to like.`}
      >
        <img src={image.thumbnailUrl} alt="" loading="lazy" draggable={false} />
        {burst > 0 && <HeartBurst key={burst} />}
        <span className="tile-meta">
          <span className={image.likedByMe ? "liked" : undefined}>
            {image.likedByMe ? "♥" : "♡"} {image.likes}
            <span className="visually-hidden"> likes</span>
          </span>
          <span>
            💬 {image.commentCount}
            <span className="visually-hidden"> comments</span>
          </span>
        </span>
      </button>
    </li>
  );
}
