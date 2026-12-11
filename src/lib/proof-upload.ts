import {
  HEIC_UPLOAD_ERROR,
  IMAGE_TOO_LARGE_ERROR,
  isHeicFile,
} from "@/lib/image-constants";
import { validateImageFile } from "@/lib/image-validation";

/** Long edge after resizing. Plenty to read view counts and hashtags. */
const MAX_EDGE_PX = 2200;
const JPEG_QUALITY = 0.86;

type Decoded = { source: CanvasImageSource; width: number; height: number; close?: () => void };

async function decodeImage(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to <img>, which decodes HEIC on Safari.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode failed"));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Re-encodes a picked screenshot as a resized JPEG in the browser. This is
 * what lets big phone screenshots, HEIC photos (where the browser can read
 * them) and gallery picks with no file extension or MIME type through.
 * They would otherwise fail validation or hit the server's body-size limit.
 */
export async function prepareProofImage(
  file: File
): Promise<{ file: File } | { error: string }> {
  if (file.type && !file.type.startsWith("image/")) {
    return { error: "فقط عکس (اسکرین‌شات) قابل انتخاب است." };
  }

  const decoded = await decodeImage(file);
  if (decoded && decoded.width > 0 && decoded.height > 0) {
    try {
      const scale = Math.min(1, MAX_EDGE_PX / Math.max(decoded.width, decoded.height));
      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(decoded.source, 0, 0, width, height);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
        );
        if (blob && blob.size > 0) {
          const compressed = new File([blob], "proof.jpg", { type: "image/jpeg" });
          const originalOk = validateImageFile(file).isValid;
          // Keep the original only if it is already valid and smaller.
          const chosen = originalOk && file.size <= compressed.size ? file : compressed;
          const check = validateImageFile(chosen);
          return check.isValid ? { file: chosen } : { error: check.error || IMAGE_TOO_LARGE_ERROR };
        }
      }
    } catch {
      // Canvas failed (memory on old phones); try the original below.
    } finally {
      decoded.close?.();
    }
  }

  if (isHeicFile(file)) return { error: HEIC_UPLOAD_ERROR };
  const check = validateImageFile(file);
  return check.isValid ? { file } : { error: check.error || "فایل نامعتبر است" };
}

/** Reads a fetch response as JSON without throwing on HTML error pages. */
type JsonResult<T> = Partial<T> & { error?: string };

export async function readJsonResponse<T extends object>(
  res: Response
): Promise<JsonResult<T>> {
  const text = await res.text().catch(() => "");
  try {
    const data = JSON.parse(text) as unknown;
    if (data && typeof data === "object") return data as JsonResult<T>;
  } catch {
    // Not JSON: proxy error page, timeout page, etc.
  }
  const fail = (error: string) => ({ error }) as JsonResult<T>;
  if (res.status === 413) return fail(IMAGE_TOO_LARGE_ERROR);
  if (res.status === 401) return fail("نشست شما منقضی شده. صفحه را تازه کنید و دوباره وارد شوید.");
  if (res.status >= 500) {
    return fail(`سرور موقتاً در دسترس نیست (کد ${res.status}). چند لحظه بعد دوباره امتحان کن.`);
  }
  return {} as JsonResult<T>;
}

const NETWORK_ERROR =
  "اتصال اینترنت قطع شد و آپلود کامل نشد. اتصال را بررسی کن و دوباره امتحان کن.";

/** Uploads a prepared proof image, retrying once on a dropped connection. */
export async function uploadProofImage(
  file: File
): Promise<{ url: string } | { error: string }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const body = new FormData();
      body.append("image", file, file.name || "proof.jpg");
      const res = await fetch("/api/upload/image", { method: "POST", body });
      const data = await readJsonResponse<{ url: string }>(res);
      if (res.ok && data.url) return { url: data.url };
      if (res.status >= 500 && attempt === 0) continue;
      return { error: data.error || `آپلود اسکرین‌شات ناموفق بود (کد ${res.status})` };
    } catch {
      if (attempt === 1) return { error: NETWORK_ERROR };
    }
  }
  return { error: NETWORK_ERROR };
}
