import { ImageTile } from "./ImageTile";
import type { BeanImage } from "./types";

interface Props {
  images: BeanImage[];
  onOpen: (id: string) => void;
  onLike: (id: string) => void;
}

export function ImageGrid({ images, onOpen, onLike }: Props) {
  return (
    <ul className="image-grid">
      {images.map((image) => (
        <ImageTile key={image.id} image={image} onOpen={onOpen} onLike={onLike} />
      ))}
    </ul>
  );
}
