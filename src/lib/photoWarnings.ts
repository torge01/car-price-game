// Per-photo AI warnings. Draft creation (Task 11) writes `<kind>:<i>` where `i` is the index in the
// INPUT list of photos, but photos that were dropped / failed / skipped are not stored, so the stored
// array is shorter. `splitPhotoWarnings` maps input indexes to stored indexes for an unedited draft.
// As soon as the owner reorders or removes photos, `updateCar` rewrites the warnings with
// `rewriteWarningsForPhotos` so they are keyed to the CURRENT order (and lost-photo warnings become the
// index-free `lost_photo:<kind>:<i>`), after which the identity mapping holds.

export const PHOTO_WARNING_KINDS = ['detect_failed', 'photo_dropped', 'photo_skipped_timeout', 'photo_failed'] as const;
export type PhotoWarningKind = (typeof PHOTO_WARNING_KINDS)[number];
const LOST_KINDS: readonly PhotoWarningKind[] = ['photo_dropped', 'photo_skipped_timeout', 'photo_failed'];

const PLAIN_RE = /^(detect_failed|photo_dropped|photo_skipped_timeout|photo_failed):(\d+)$/;
const LOST_RE = /^lost_photo:(detect_failed|photo_dropped|photo_skipped_timeout|photo_failed):(\d+)$/;

export type SplitWarnings = {
  /** stored photo index -> warning kinds to badge on that photo */
  perPhoto: Map<number, PhotoWarningKind[]>;
  /** everything else, shown in the list at the top (includes lost photos, which have no stored photo to badge) */
  general: string[];
};

function parsePlain(w: string): { kind: PhotoWarningKind; index: number } | null {
  const m = PLAIN_RE.exec(w);
  return m ? { kind: m[1] as PhotoWarningKind, index: Number(m[2]) } : null;
}

export function splitPhotoWarnings(warnings: string[], storedCount: number): SplitWarnings {
  const lost = warnings.flatMap((w) => {
    const p = parsePlain(w);
    return p && LOST_KINDS.includes(p.kind) ? [p.index] : [];
  });
  const lostSet = new Set(lost);
  const perPhoto = new Map<number, PhotoWarningKind[]>();
  const general: string[] = [];
  for (const w of warnings) {
    const p = parsePlain(w);
    if (p && p.kind === 'detect_failed' && !lostSet.has(p.index)) {
      const stored = p.index - lost.filter((l) => l < p.index).length;
      if (stored < storedCount) {
        perPhoto.set(stored, [...(perPhoto.get(stored) ?? []), p.kind]);
        continue;
      }
    }
    general.push(w);
  }
  return { perPhoto, general };
}

/** Re-key per-photo warnings after the stored photo list changed from `oldPaths` to `newPaths`. */
export function rewriteWarningsForPhotos(warnings: string[], oldPaths: string[], newPaths: string[]): string[] {
  const { perPhoto, general } = splitPhotoWarnings(warnings, oldPaths.length);
  const out: string[] = [];
  for (const w of general) {
    const p = parsePlain(w);
    out.push(p ? `lost_photo:${p.kind}:${p.index}` : w);
  }
  for (const [stored, kinds] of perPhoto) {
    const idx = newPaths.indexOf(oldPaths[stored]);
    if (idx >= 0) for (const k of kinds) out.push(`${k}:${idx}`);
  }
  return out;
}

/** `lost_photo:<kind>:<i>` or plain `<kind>:<i>` -> the pieces, for display. */
export function parseLostOrPlain(w: string): { kind: PhotoWarningKind; index: number } | null {
  const m = LOST_RE.exec(w);
  return m ? { kind: m[1] as PhotoWarningKind, index: Number(m[2]) } : parsePlain(w);
}
