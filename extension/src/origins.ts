/** https anywhere; http only for localhost / 127.0.0.1. Returns a match pattern or null. */
export function pattern(u: string): string | null {
  try {
    const x = new URL(u);
    const local = x.hostname === 'localhost' || x.hostname === '127.0.0.1';
    if (x.protocol !== 'https:' && !(x.protocol === 'http:' && local)) return null;
    return `${x.protocol}//${x.hostname}/*`;
  } catch {
    return null;
  }
}
