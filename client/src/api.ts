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

/** Thrown when the admin password is missing or wrong. */
export class UnauthorizedError extends ApiError {}

/**
 * Uploads a photo for review. Uses XMLHttpRequest rather than fetch because
 * fetch can't report upload progress, which matters on slow mobile networks.
 */
export function uploadImage(
  file: File,
  description: string,
  onProgress: (fraction: number) => void,
): Promise<{ id: string; status: "pending" }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const data = xhr.response as { error?: string; id?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && data?.id) {
        resolve(data as { id: string; status: "pending" });
      } else {
        reject(new ApiError(data?.error ?? `Upload failed (${xhr.status})`, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError("Upload failed. Check your connection and try again.", 0));
    const form = new FormData();
    form.append("description", description);
    form.append("image", file);
    xhr.send(form);
  });
}

// ---- Admin ----

export interface PendingImage {
  id: string;
  url: string;
  thumbnailUrl: string;
  alt: string;
  width: number;
  height: number;
  createdAt: string;
}

async function adminRequest(token: string, path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (res.ok) return res;
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  const message = data?.error ?? `Request failed (${res.status})`;
  throw res.status === 401 ? new UnauthorizedError(message, 401) : new ApiError(message, res.status);
}

export async function checkAdmin(token: string): Promise<void> {
  await adminRequest(token, "/check");
}

export async function fetchPending(token: string): Promise<PendingImage[]> {
  return ((await (await adminRequest(token, "/pending")).json()) as { images: PendingImage[] }).images;
}

export async function approveImage(token: string, id: string): Promise<void> {
  await adminRequest(token, `/images/${id}/approve`, { method: "POST" });
}

export async function rejectImage(token: string, id: string, reason: string): Promise<void> {
  await adminRequest(token, `/images/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
}
