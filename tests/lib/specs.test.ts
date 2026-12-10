import { describe, expect, it } from 'vitest';
import { EMPTY_SPECS, isChargeable, normalizeSpecs } from '@/lib/specs';

describe('normalizeSpecs', () => {
  it('turns an empty object or null into empty specs', () => {
    expect(normalizeSpecs({})).toEqual(EMPTY_SPECS);
    expect(normalizeSpecs(null)).toEqual(EMPTY_SPECS);
    expect(normalizeSpecs([])).toEqual(EMPTY_SPECS);
  });

  it('keeps the values of an old-shape car and fills the new fields with null', () => {
    const s = normalizeSpecs({ year: 2019, km: 98000, fuel: 'Dizel', paintedParts: ['kaput'] });
    expect(s.year).toBe(2019);
    expect(s.km).toBe(98000);
    expect(s.fuel).toBe('Dizel');
    expect(s.paintedParts).toEqual(['kaput']);
    expect(s.heavyDamage).toBeNull();
    expect(s.make).toBeNull();
    expect(s.changedParts).toEqual([]);
  });

  it('drops wrong-typed values', () => {
    const s = normalizeSpecs({ heavyDamage: 'yes', year: '2019', paintedParts: 'x', make: 5 });
    expect(s.heavyDamage).toBeNull();
    expect(s.year).toBeNull();
    expect(s.paintedParts).toEqual([]);
    expect(s.make).toBeNull();
  });

  it('keeps every new field', () => {
    const full = {
      ...EMPTY_SPECS, make: 'Porsche', series: '911', model: 'Turbo', condition: 'İkinci El', engineSize: '3600 cc',
      warranty: 'Hayır', heavyDamage: false, plateOrigin: 'Türkiye (TR) Plakalı',
    };
    expect(normalizeSpecs(full)).toEqual(full);
  });

  it('keeps the electric-car rows (Menzil, Hızlı Şarj Süresi); old cars get null', () => {
    const ev = { ...EMPTY_SPECS, fuel: 'Elektrik', range: '450 km', fastChargeTime: '30 dk' };
    expect(normalizeSpecs(ev)).toEqual(ev);
    expect(normalizeSpecs({ year: 2015 })).toMatchObject({ range: null, fastChargeTime: null });
  });
});

describe('isChargeable', () => {
  it('is true for electric cars and hybrids (plug-ins are listed as Hibrit), whatever the letter case', () => {
    for (const fuel of ['Elektrik', ' ELEKTRİK ', 'elektrik', 'Hibrit', 'HİBRİT', 'Plug-in Hibrit', 'Hybrid']) {
      expect(isChargeable(fuel)).toBe(true);
    }
  });
  it('is false for fuel cars and unknown fuel', () => {
    for (const fuel of ['Benzin', 'Dizel', 'Benzin & LPG', '', null]) expect(isChargeable(fuel)).toBe(false);
  });
});
