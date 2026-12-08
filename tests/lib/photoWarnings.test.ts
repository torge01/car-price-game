import { describe, expect, it } from 'vitest';
import { rewriteWarningsForPhotos, splitPhotoWarnings } from '@/lib/photoWarnings';

describe('splitPhotoWarnings', () => {
  it('maps input indexes to stored indexes, skipping photos that were not stored', () => {
    const r = splitPhotoWarnings(['text:x', 'photo_failed:1', 'detect_failed:2', 'detect_failed:0'], 2);
    expect([...r.perPhoto]).toEqual([[1, ['detect_failed']], [0, ['detect_failed']]]);
    expect(r.general).toEqual(['text:x', 'photo_failed:1']);
  });
  it('keeps unmappable and lost-photo warnings in the general list', () => {
    const r = splitPhotoWarnings(['detect_failed:9', 'photo_dropped:3', 'detect_failed:3'], 2);
    expect(r.perPhoto.size).toBe(0);
    expect(r.general).toHaveLength(3);
  });
  it('is the identity once rewritten', () => {
    const w = rewriteWarningsForPhotos(['photo_failed:0', 'detect_failed:2'], ['a', 'b'], ['b', 'a']);
    expect(w).toEqual(['lost_photo:photo_failed:0', 'detect_failed:0']);
    const r = splitPhotoWarnings(w, 2);
    expect([...r.perPhoto.keys()]).toEqual([0]);
  });
});
