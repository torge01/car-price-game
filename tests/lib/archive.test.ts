import { describe, expect, it } from 'vitest';
import { archiveWindow, inArchive } from '@/lib/archive';

describe('archive window', () => {
  it('spans today-30 to today-1 in Istanbul time', () => {
    expect(archiveWindow(new Date('2026-12-12T09:00:00Z'))).toEqual({ from: '2026-11-12', to: '2026-12-11' });
    // 21:30 UTC on the 11th is already 00:30 on the 12th in Istanbul
    expect(archiveWindow(new Date('2026-12-11T21:30:00Z'))).toEqual({ from: '2026-11-12', to: '2026-12-11' });
  });

  it('inArchive accepts only real dates inside the window', () => {
    const now = new Date('2026-12-12T09:00:00Z');
    expect(inArchive('2026-11-12', now)).toBe(true);
    expect(inArchive('2026-12-11', now)).toBe(true);
    for (const d of ['2026-11-11', '2026-12-12', '2026-02-30', 'x']) expect(inArchive(d, now)).toBe(false);
  });
});
