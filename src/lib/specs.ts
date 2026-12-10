import type { CarSpecs } from '@/lib/types';

/** Most photos a car may have when approved (the game shows at most this many). */
export const MAX_APPROVE_PHOTOS = 12;

/** Text fields of `CarSpecs`, in display order. */
export const SPEC_TEXT_KEYS = [
  'make', 'series', 'model', 'fuel', 'gearbox', 'condition', 'bodyType', 'enginePower', 'engineSize',
  'drivetrain', 'color', 'warranty', 'plateOrigin', 'sellerType', 'range', 'fastChargeTime',
] as const;
export const SPEC_NUMBER_KEYS = ['year', 'km', 'damageRecordTL'] as const;
export const SPEC_LIST_KEYS = ['paintedParts', 'changedParts'] as const;

export const EMPTY_SPECS: CarSpecs = {
  make: null, series: null, model: null, year: null, km: null, fuel: null, gearbox: null, condition: null,
  bodyType: null, enginePower: null, engineSize: null, drivetrain: null, color: null, warranty: null,
  heavyDamage: null, plateOrigin: null, sellerType: null, paintedParts: [], changedParts: [], damageRecordTL: null,
  range: null, fastChargeTime: null,
};

/**
 * Yakıt says Elektrik or Hibrit (any letter case): the car may show Menzil / Hızlı Şarj Süresi.
 * The listing site labels plug-in hybrids just "Hibrit"; regular hybrids have those rows empty, so they show nothing extra.
 */
export function isChargeable(fuel: string | null): boolean {
  const f = fuel?.trim().toLocaleLowerCase('tr-TR') ?? '';
  return f === 'elektrik' || f.includes('hibrit') || f.includes('hybrid');
}

/**
 * Any stored specs JSON -> a complete `CarSpecs`. Cars saved before a field existed (or with a wrong-typed value)
 * get null / [] for it, so old rows are always safe to show and edit.
 */
export function normalizeSpecs(raw: unknown): CarSpecs {
  const out: CarSpecs = { ...EMPTY_SPECS, paintedParts: [], changedParts: [] };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const o = raw as Record<string, unknown>;
  for (const k of SPEC_TEXT_KEYS) if (typeof o[k] === 'string') out[k] = o[k];
  for (const k of SPEC_NUMBER_KEYS) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  for (const k of SPEC_LIST_KEYS) {
    const v = o[k];
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = [...v];
  }
  if (typeof o.heavyDamage === 'boolean') out.heavyDamage = o.heavyDamage;
  return out;
}
