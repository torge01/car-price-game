import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { collectListing } from '../../extension/src/collect';

const fixture = readFileSync('tests/fixtures/listing.html', 'utf8');
const parse = (s: string) => new DOMParser().parseFromString(s, 'text/html');

describe('collectListing', () => {
  it('collects number, container html and full-size photos of this listing only', () => {
    const r = collectListing(parse(fixture));
    expect(r.listingNo).toBe('1111111111');
    expect(r.html).toContain('id="classifiedDetail"');
    expect(r.photoUrls).toHaveLength(3);
    expect(r.photoUrls.every((u) => u.includes('_1111111111'))).toBe(true);
    expect(r.photoUrls.some((u) => u.includes('thmb_'))).toBe(false);
    expect(r.photoUrls.some((u) => u.includes('2222222222'))).toBe(false);
    expect(r.photoUrls[2]).toBe('https://i0.shbdn.com/photos/11/11/11/x16_1111111111ghi.avif');
  });

  it('de-duplicates upgraded addresses', () => {
    const doc = parse(
      `<div id="classifiedDetail">İlan No 5<img class="s-image" data-source="https://i0.shbdn.com/p/thmb_5a.avif"><img class="s-image" lazy-src="https://i0.shbdn.com/p/x5_5a.avif"></div>`,
    );
    expect(collectListing(doc).photoUrls).toEqual(['https://i0.shbdn.com/p/x16_5a.avif']);
  });

  it('returns nulls on an unrelated page', () => {
    expect(collectListing(parse('<html><body>başka sayfa</body></html>'))).toEqual({
      listingNo: null,
      html: null,
      photoUrls: [],
    });
  });
});
