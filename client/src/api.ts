import type { BeanComment, BeanImage, BeanImageDetail, LikeState } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export async function fetchImages(signal?: AbortSignal): Promise<BeanImage[]> {
  return (await request<{ images: BeanImage[] }>("/api/images", { signal })).images;
}

export async function fetchImage(id: string, signal?: AbortSignal): Promise<BeanImageDetail> {
  return (await request<{ image: BeanImageDetail }>(`/api/images/${id}`, { signal })).image;
}

export function setLiked(id: string, liked: boolean): Promise<LikeState> {
  return request<LikeState>(`/api/images/${id}/like`, { method: liked ? "POST" : "DELETE" });
}

export async function postComment(id: string, body: string): Promise<BeanComment> {
  const result = await request<{ comment: BeanComment }>(`/api/images/${id}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  return result.comment;
}
