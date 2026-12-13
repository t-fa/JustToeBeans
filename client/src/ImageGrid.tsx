import type { BeanImage } from "./types";

interface Props {
  images: BeanImage[];
}

// Click-to-open and double-click-to-like come in the next step; for now each
// tile just shows the thumbnail and its counts.
export function ImageGrid({ images }: Props) {
  return (
    <ul className="image-grid">
      {images.map((image) => (
        <li key={image.id} className="tile">
          <img src={image.thumbnailUrl} alt={image.alt} loading="lazy" />
          <div className="tile-meta" aria-label={`${image.likes} likes, ${image.commentCount} comments`}>
            <span>♥ {image.likes}</span>
            <span>💬 {image.commentCount}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
