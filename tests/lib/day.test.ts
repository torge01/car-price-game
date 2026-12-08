import { describe, it, expect } from 'vitest';
import { istanbulDate, msUntilNextIstanbulMidnight } from '@/lib/day';

describe('istanbul day', () => {
  it('date rolls over at 21:00Z', () => {
    expect(istanbulDate(new Date('2026-12-07T20:59:00Z'))).toBe('2026-12-07');
    expect(istanbulDate(new Date('2026-12-07T21:00:00Z'))).toBe('2026-12-08');
  });
  it('ms until midnight', () => {
    expect(msUntilNextIstanbulMidnight(new Date('2026-12-07T20:00:00Z'))).toBe(3_600_000);
    expect(msUntilNextIstanbulMidnight(new Date('2026-12-07T21:00:00Z'))).toBe(86_400_000);
  });
});
