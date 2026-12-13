/** An approved image as returned by GET /api/images. */
export interface BeanImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  likes: number;
  commentCount: number;
}
