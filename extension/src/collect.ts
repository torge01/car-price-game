export type Collected = { listingNo: string | null; html: string | null; photoUrls: string[] };

/** Runs in the content script (needs a DOM). Collects only this listing's data. */
export function collectListing(doc: Document): Collected {
  const detail = doc.getElementById('classifiedDetail');
  const text = (detail ?? doc.body)?.textContent ?? '';
  const listingNo = /İlan No\s*(\d+)/.exec(text)?.[1] ?? null;
  const html = detail ? detail.outerHTML : null;
  const photoUrls: string[] = [];
  if (listingNo) {
    for (const img of Array.from(doc.querySelectorAll('img.s-image'))) {
      const raw = img.getAttribute('data-source') || img.getAttribute('lazy-src');
      if (!raw) continue;
      const file = raw.split('?')[0].split('/').pop() ?? '';
      if (!file.includes(`_${listingNo}`)) continue;
      const url = raw.replace(/\/(?:thmb|x5)_([^/]*)$/, '/x16_$1');
      if (!photoUrls.includes(url)) photoUrls.push(url);
    }
  }
  return { listingNo, html, photoUrls };
}
