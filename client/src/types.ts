/** An approved image as returned by the API. */
export interface BeanImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  likes: number;
  commentCount: number;
  likedByMe: boolean;
}

export interface BeanComment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface BeanImageDetail extends BeanImage {
  comments: BeanComment[];
}

/** The fields of an image that liking changes. */
export type LikeState = Pick<BeanImage, "likes" | "likedByMe">;
