/** Throws unless `url` points at a local Supabase. The test suite wipes tables, so it must never reach a hosted project. */
export function assertLocalSupabase(url: string): void {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error(`Refusing to run: NEXT_PUBLIC_SUPABASE_URL is not a valid URL (${JSON.stringify(url)}).`);
  }
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(
      `Refusing to run tests against ${host}: they delete data, and only a local Supabase (127.0.0.1 or localhost) is allowed. ` +
        'Unset NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY to use the local stack.',
    );
  }
}
