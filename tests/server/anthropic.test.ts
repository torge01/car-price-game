// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const ctor = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({ default: class { constructor(o: unknown) { ctor(o); } } }));

import { createAnthropic } from '@/server/admin/anthropic';

afterEach(() => vi.unstubAllEnvs());

describe('createAnthropic', () => {
  it('uses a 15 s timeout and one retry', () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'k');
    createAnthropic();
    expect(ctor).toHaveBeenCalledWith({ apiKey: 'k', timeout: 15_000, maxRetries: 1 });
  });
  it('throws without a key', () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect(() => createAnthropic()).toThrow();
  });
});
