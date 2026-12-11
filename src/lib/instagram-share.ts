import "server-only";
import { instagramShareUrl, normalizeInstagramPostUrl } from "@/lib/validations";

const RESOLVE_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

/** Post URL hidden in a redirect target, including login's ?next=/reel/... */
function postUrlFromLocation(location: string): string | null {
  let absolute: URL;
  try {
    absolute = new URL(location, "https://www.instagram.com");
  } catch {
    return null;
  }
  const direct = normalizeInstagramPostUrl(absolute.toString());
  if (direct) return direct;
  const next = absolute.searchParams.get("next");
  return next
    ? normalizeInstagramPostUrl(new URL(next, "https://www.instagram.com").toString())
    : null;
}

/**
 * Turns whatever the creator pasted into the post URL the rest of the app
 * stores. Share links (instagram.com/share/...) are followed through
 * Instagram's redirect; everything else is left for the zod schema.
 * Best effort: if Instagram can't be reached the original value comes back
 * and the schema reports the usual invalid-link error.
 */
export async function resolveInstagramPostInput(raw: unknown): Promise<unknown> {
  if (typeof raw !== "string") return raw;
  if (normalizeInstagramPostUrl(raw)) return raw;

  const share = instagramShareUrl(raw);
  if (!share) return raw;

  let url = share;
  try {
    for (let hop = 0; hop < MAX_REDIRECTS; hop += 1) {
      const res = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      const location = res.headers.get("location");
      if (!location) break;
      const resolved = postUrlFromLocation(location);
      if (resolved) return resolved;
      url = new URL(location, url).toString();
    }
  } catch (error) {
    console.warn("Could not resolve Instagram share link:", error);
  }
  return raw;
}

/** Same as resolveInstagramPostInput, applied to a request body's instagramPostUrl. */
export async function withResolvedPostUrl(body: unknown): Promise<unknown> {
  if (!body || typeof body !== "object" || !("instagramPostUrl" in body)) return body;
  const record = body as Record<string, unknown>;
  return {
    ...record,
    instagramPostUrl: await resolveInstagramPostInput(record.instagramPostUrl),
  };
}
