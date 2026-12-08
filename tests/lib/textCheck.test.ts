import { describe, expect, it } from 'vitest';
import { flagText } from '@/lib/textCheck';

const reasons = (text: string, price: number | null) => flagText(text, price).map((f) => f.reason);

describe('flagText phones', () => {
  it.each([
    ['Aracım temiz, tel 0532 123 45 67', '0532 123 45 67'],
    ['ara 0 (531) 438 73 48 şimdi', '0 (531) 438 73 48'],
    ['+90 532 1234567 yaz', '+90 532 1234567'],
    ['yaz 05 32 123 45 67 ok', '05 32 123 45 67'],
    ['yaz 532 12 34 567 ok', '532 12 34 567'],
    ['yaz 532-123-45-67 ok', '532-123-45-67'],
    ['no: 05321234567.', '05321234567'],
  ])('flags %s', (text, expected) => {
    const phones = flagText(text, null).filter((f) => f.reason === 'phone');
    expect(phones).toHaveLength(1);
    expect(phones[0].match).toBe(expected);
    expect(text.slice(phones[0].start, phones[0].end)).toBe(expected);
  });

  it('does not treat prices or km as phones', () => {
    expect(reasons('1.250.000 TL, 98.000 km', null)).not.toContain('phone');
  });
});

describe('flagText amounts and keywords', () => {
  it('flags keyword and amount for a price phrase', () => {
    const r = reasons('son fiyat 1.250.000 TL', null);
    expect(r).toContain('keyword');
    expect(r).toContain('amount');
  });

  it('flags "50 bin" as amount plus keyword', () => {
    const r = reasons('pazarlık payı 50 bin var', null);
    expect(r).toContain('keyword');
    expect(r).toContain('amount');
  });

  it('ignores km and engine numbers', () => {
    const r = reasons('motor 1.6 TDI, 98.000 km', 1_650_000);
    expect(r).not.toContain('near_price');
    expect(r).not.toContain('amount');
  });

  it('flags two keywords with Turkish suffix punctuation', () => {
    const f = flagText("WhatsApp'tan yazın, arayın", null);
    expect(f.filter((x) => x.reason === 'keyword')).toHaveLength(2);
  });

  it('respects word starts, with Turkish case folding', () => {
    expect(reasons('Aracım temiz, İLETİŞİM için', null)).toEqual(['keyword']);
    expect(reasons('araba aramak telaş', null)).toEqual([]);
  });

  it('offsets index into the original string', () => {
    const text = 'İİİ Telefon';
    const [f] = flagText(text, null);
    expect(text.slice(f.start, f.end)).toBe('Telefon');
  });
});

describe('flagText near_price', () => {
  it('flags shorthand 1M5 near 1.5M', () => {
    expect(reasons('1M5 olur', 1_500_000)).toContain('near_price');
  });
  it('flags "1,5 milyon" and "1.500 bin"', () => {
    expect(reasons('1,5 milyon', 1_450_000)).toContain('near_price');
    expect(reasons('1.500 bin', 1_450_000)).toContain('near_price');
  });
  it('does not flag far numbers or when price is null', () => {
    expect(reasons('800 bin', 1_500_000)).not.toContain('near_price');
    expect(reasons('1M5 olur', null)).not.toContain('near_price');
  });
  it('ignores years', () => {
    expect(reasons('2019 model', 2_000)).not.toContain('near_price');
  });
});

describe('flagText Turkish suffixes', () => {
  it.each([
    ['Fiyatı 850 bin', 'Fiyatı'],
    ['fiyatını sorun', 'fiyatını'],
    ['Telefonum 532', 'Telefonum'],
    ['numaram burada', 'numaram'],
    ['mesajla ulaşın', 'mesajla'],
    ['aramayın', 'aramayın'],
    ['arayabilirsiniz', 'arayabilirsiniz'],
    ['iletisim icin', 'iletisim'],
    ['İletişimde kalın', 'İletişimde'],
    ['tel bırakın', 'tel'],
  ])('flags %s', (text, word) => {
    const k = flagText(text, null).filter((f) => f.reason === 'keyword');
    expect(k.map((f) => f.match)).toContain(word);
    const f = k.find((x) => x.match === word)!;
    expect(text.slice(f.start, f.end)).toBe(word);
  });
  it.each(['araç', 'araba', 'telaş', 'Aracım', 'telaşlı'])('does not flag %s', (text) => {
    expect(flagText(text, null).filter((f) => f.reason === 'keyword')).toEqual([]);
  });
});

describe('flagText spaced and k amounts', () => {
  it('reads 1 250 000 as one amount and near_price', () => {
    const f = flagText('1 250 000', 1_250_000);
    expect(f.map((x) => x.reason).sort()).toEqual(['amount', 'near_price']);
    expect(f[0].match).toBe('1 250 000');
  });
  it('handles 850 000 TL, 850K and 850 k', () => {
    for (const t of ['850 000 TL', '850K', '850 k']) {
      const f = flagText(t, 850_000);
      expect(f.map((x) => x.reason).sort()).toEqual(['amount', 'near_price']);
    }
  });
  it('does not turn spaced km into an amount', () => {
    expect(flagText('98 000 km', 98_000)).toEqual([]);
  });
  it('phone wins over amount', () => {
    const r = flagText('0532 123 45 67', 5_321_234_567).map((x) => x.reason);
    expect(r).toEqual(['phone']);
  });
});
