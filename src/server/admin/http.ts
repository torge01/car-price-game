/** Shared helpers for the admin mutation routes. */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (s: string) => UUID_RE.test(s);

/**
 * Requires `content-type: application/json`. A cross-site HTML form can only send urlencoded /
 * multipart / text-plain bodies, so this keeps a cookie-riding form post from reaching the handler.
 * Returns the parsed body, or a Response (415 / 400) to return as is.
 */
export async function readJson(req: Request): Promise<{ body: unknown } | { response: Response }> {
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return { response: Response.json({ error: 'unsupported_media_type' }, { status: 415 }) };
  try {
    return { body: await req.json() };
  } catch {
    return { response: Response.json({ error: 'invalid_json' }, { status: 400 }) };
  }
}
