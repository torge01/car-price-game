import { describe, expect, it } from 'vitest';
import { assertLocalSupabase } from '../helpers/localGuard';

describe('assertLocalSupabase', () => {
  it('accepts local hosts', () => {
    expect(() => assertLocalSupabase('http://127.0.0.1:54321')).not.toThrow();
    expect(() => assertLocalSupabase('http://localhost:54321')).not.toThrow();
  });
  it('refuses hosted and look-alike hosts and junk', () => {
    for (const u of ['https://abcdefgh.supabase.co', 'http://127.0.0.1.evil.com', 'https://localhost.example.com', 'http://192.168.1.5:54321', 'not a url', '']) {
      expect(() => assertLocalSupabase(u), u).toThrow(/Refusing/);
    }
  });
});
