// Temporary in-memory image list so the front page has something to show.
// Replaced by the database once the data model lands; the SVGs in
// server/sample-images are drawn placeholders, not real toe bean photos.

export interface BeanImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  likes: number;
  commentCount: number;
}

export const sampleImages: BeanImage[] = Array.from({ length: 12 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  const url = `/images/sample/bean-${n}.svg`;
  return {
    id: `sample-${n}`,
    url,
    thumbnailUrl: url,
    alt: `Placeholder toe beans ${i + 1}`,
    likes: (i * 7) % 23,
    commentCount: (i * 3) % 5,
  };
});
