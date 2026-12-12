import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { flagText } from '@/lib/textCheck';

const refresh = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }));

const { default: CarEditor } = await import('@/components/admin/CarEditor');
const { FlaggedText } = await import('@/components/admin/FlaggedText');
import { EMPTY_SPECS } from '@/lib/specs';
type Data = Parameters<typeof CarEditor>[0]['car'];

const specs = { ...EMPTY_SPECS, year: 2018, km: 100000, fuel: 'Benzin', gearbox: 'Manuel', color: 'Beyaz', bodyType: 'Sedan', enginePower: '100 HP', drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null };
const photo = (n: number) => ({ path: `p${n}.webp`, width: 400, height: 300, url: `http://x/p${n}.webp` });
const base = (over: Partial<Data> = {}): Data => ({
  id: 'c1', status: 'draft', title: 'Honda Civic', city: 'İstanbul', district: 'Kadıköy', listedOn: '2026-12-01', specs,
  price: null, playDate: null, position: null, mode: 'regular',
  photos: [photo(1), photo(2)], aiWarnings: [], guessCount: 0, slotLocked: false, ...over,
});

const fetchMock = vi.fn();
beforeEach(() => {
  refresh.mockReset();
  push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const reply = (status: number, json: unknown) => fetchMock.mockResolvedValueOnce({ status, json: async () => json });

describe('FlaggedText', () => {
  it('highlights flagged spans and shows the reason on tap', () => {
    const text = 'Arayın 0532 123 45 67';
    render(<FlaggedText text={text} flags={flagText(text, null)} />);
    const marks = document.querySelectorAll('mark');
    expect(marks.length).toBeGreaterThanOrEqual(2);
    expect(marks[0].getAttribute('title')).toBeTruthy();
    fireEvent.click(marks[0]);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});

describe('CarEditor', () => {
  it('formats the price like the guess box and highlights near-price numbers in the title', () => {
    render(<CarEditor car={base({ title: 'Honda Civic 850.000 TL 0532 123 45 67' })} />);
    const price = document.querySelector<HTMLInputElement>('div.border-green-600 input')!;
    fireEvent.change(price, { target: { value: '850000' } });
    expect(price.value).toBe('850.000');
    const reasons = [...document.querySelectorAll('mark')].map((m) => m.getAttribute('data-reason') ?? '').join(' ');
    expect(reasons).toContain('near_price');
    expect(reasons).toContain('phone');
  });

  it('has no description field', () => {
    render(<CarEditor car={base()} />);
    expect(document.querySelectorAll('textarea')).toHaveLength(0);
    expect(screen.queryByText(/açıklama/i)).toBeNull();
  });

  it('lists warnings on top and badges the photo whose plate scan failed (input index mapped past a dropped photo)', () => {
    render(<CarEditor car={base({ aiWarnings: ['photo_dropped:1', 'detect_failed:2', 'text_flagged:description'] })} />);
    const list = screen.getByRole('region', { name: /uyarıları/ });
    expect(within(list).getByText(/2\. fotoğraf: plaka taraması yapılamadı/)).toBeTruthy();
    expect(within(list).getByText(/girdi fotoğrafı uygun bulunmadığı/)).toBeTruthy();
    const badges = screen.getAllByTestId('photo-badge');
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toContain('Plaka taraması yapılamadı — elle kontrol edin');
    expect(badges[0].closest('li')!.querySelector('img')!.getAttribute('src')).toBe('http://x/p2.webp');
  });

  it('shows approve errors in Turkish and does not refresh', async () => {
    reply(200, { ok: true });
    reply(422, { errors: ['no_price', 'no_slot', 'too_many_photos'] });
    render(<CarEditor car={base()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(await screen.findByText('Fiyat yazılmamış')).toBeTruthy();
    expect(screen.getByText('Oynanacak gün ve sıra seçilmemiş')).toBeTruthy();
    expect(screen.getByText('En fazla 12 fotoğraf olabilir')).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/cars/c1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/admin/cars/c1/approve');
  });

  it('edits the new detail fields and sends them on save', async () => {
    reply(200, { ok: true });
    render(<CarEditor car={base()} />);
    for (const label of ['Marka', 'Seri', 'Model', 'Araç Durumu', 'Motor Hacmi', 'Servis Garantisi', 'Plaka / Uyruk']) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    const heavy = screen.getByLabelText('Ağır Hasar Kayıtlı') as HTMLSelectElement;
    expect([...heavy.options].map((o) => o.textContent)).toEqual(['—', 'Evet', 'Hayır']);
    fireEvent.change(screen.getByLabelText('Seri'), { target: { value: 'Civic' } });
    fireEvent.change(heavy, { target: { value: 'yes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).specs;
    expect(sent.series).toBe('Civic');
    expect(sent.heavyDamage).toBe(true);
  });

  it('edits Menzil and Hızlı Şarj Süresi and sends them on save', async () => {
    reply(200, { ok: true });
    render(<CarEditor car={base()} />);
    fireEvent.change(screen.getByLabelText('Menzil'), { target: { value: '450 km' } });
    fireEvent.change(screen.getByLabelText('Hızlı Şarj Süresi'), { target: { value: '30 dk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).specs;
    expect(sent.range).toBe('450 km');
    expect(sent.fastChargeTime).toBe('30 dk');
  });

  it('saves an old car with every detail field present', async () => {
    reply(200, { ok: true });
    render(<CarEditor car={base({ specs: { ...EMPTY_SPECS, year: 2015 } })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).specs;
    expect(Object.keys(sent).sort()).toEqual(Object.keys(EMPTY_SPECS).sort());
    expect(sent).toEqual({ ...EMPTY_SPECS, year: 2015 });
  });

  it('counts photos against the 12 limit and says how many to remove', () => {
    const { unmount } = render(<CarEditor car={base({ photos: Array.from({ length: 15 }, (_, i) => photo(i + 1)) })} />);
    const counter = screen.getByTestId('photo-count');
    expect(counter.textContent).toContain('15 / 12');
    expect(counter.textContent).toContain('3 fotoğraf çıkarın');
    expect(counter.className).toContain('text-red');
    unmount();
    render(<CarEditor car={base({ photos: Array.from({ length: 12 }, (_, i) => photo(i + 1)) })} />);
    const ok = screen.getByTestId('photo-count');
    expect(ok.textContent).toContain('12 / 12');
    expect(ok.textContent).not.toContain('çıkarın');
    expect(ok.className).not.toContain('text-red');
  });

  it('the too-many-photos approve error says how many to remove', async () => {
    reply(200, { ok: true });
    reply(422, { errors: ['too_many_photos'] });
    render(<CarEditor car={base({ photos: Array.from({ length: 14 }, (_, i) => photo(i + 1)) })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Onayla' }));
    expect(await screen.findByText('En fazla 12 fotoğraf olabilir: 2 fotoğraf çıkarın')).toBeTruthy();
  });

  it.each([
    ['1.4m', 1_400_000], ['1,5 milyon', 1_500_000], ['850 bin', 850_000], ['1400000', 1_400_000],
  ])('price field typed key by key: %s saves as %i', async (text, value) => {
    reply(200, { ok: true });
    render(<CarEditor car={base()} />);
    const price = document.querySelector<HTMLInputElement>('div.border-green-600 input')!;
    for (const ch of text) fireEvent.change(price, { target: { value: price.value + ch } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).price).toBe(value);
  });

  it('save sends the typed price and refreshes; a locked price is disabled and not sent', async () => {
    reply(200, { ok: true });
    const { unmount } = render(<CarEditor car={base()} />);
    const price = document.querySelector<HTMLInputElement>('div.border-green-600 input')!;
    fireEvent.change(price, { target: { value: '1500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ price: 1_500_000, title: 'Honda Civic' });
    expect(Object.keys(JSON.parse(fetchMock.mock.calls[0][1].body))).not.toContain('playDate');
    expect(Object.keys(JSON.parse(fetchMock.mock.calls[0][1].body))).not.toContain('description');
    unmount();
    render(<CarEditor car={base({ price: 900_000, guessCount: 3 })} />);
    expect(document.querySelector<HTMLInputElement>('div.border-green-600 input')!.disabled).toBe(true);
  });

  it('only approved cars can be pulled, and only after confirming', async () => {
    const { unmount } = render(<CarEditor car={base()} />);
    expect(screen.queryByRole('button', { name: 'Yayından kaldır' })).toBeNull();
    unmount();
    reply(200, { ok: true });
    render(<CarEditor car={base({ status: 'approved', price: 100_000, playDate: '2026-12-08', position: 1 })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Yayından kaldır' }));
    expect(fetchMock).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vazgeç' }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yayından kaldır' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, kaldır' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/cars/c1/pull');
  });

  it('reordering marks photos dirty (blur disabled) and removal is sent as a photos patch', async () => {
    reply(200, { ok: true });
    render(<CarEditor car={base()} />);
    expect((screen.getByRole('button', { name: 'Bulanıklaştır 1' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Aşağı taşı 1' }));
    expect((screen.getByRole('button', { name: 'Bulanıklaştır 1' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Kaldır 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).photos).toEqual([{ path: 'p1.webp', width: 400, height: 300 }]);
  });

  it('does not report Kaydedildi when the year is not a number, and locks the slot fields when locked', async () => {
    const { unmount } = render(<CarEditor car={base()} />);
    fireEvent.change(screen.getByLabelText('Yıl'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Yıl, KM ve hasar kaydı yalnızca sayı olmalı')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();
    render(<CarEditor car={base({ status: 'pulled', slotLocked: true, playDate: '2026-12-08', position: 2 })} />);
    expect(screen.getByText('Günü ve sırası artık değiştirilemez.')).toBeTruthy();
    expect((document.querySelector('input[type="date"]:not([value="2026-12-01"])') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('combobox', { name: 'Sıra' }) as HTMLSelectElement).disabled).toBe(true);
  });

  it('has a Normal/Zor choice showing the car mode, sent only when changed, locked with the slot', async () => {
    reply(200, { ok: true });
    reply(200, { ok: true });
    const { unmount } = render(<CarEditor car={base({ mode: 'zor' })} />);
    const sel = screen.getByLabelText('Oyun') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['Normal', 'Zor']);
    expect(sel.value).toBe('zor');
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('mode');
    fireEvent.change(sel, { target: { value: 'regular' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).mode).toBe('regular');
    unmount();
    render(<CarEditor car={base({ status: 'pulled', slotLocked: true, playDate: '2026-12-08', position: 2 })} />);
    expect((screen.getByLabelText('Oyun') as HTMLSelectElement).disabled).toBe(true);
  });

  it('clearing the price of a draft sends null', async () => {
    reply(200, { ok: true });
    render(<CarEditor car={base({ price: 5000 })} />);
    fireEvent.change(document.querySelector<HTMLInputElement>('div.border-green-600 input')!, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).price).toBeNull();
  });

  it('the blur rectangle stops following the pointer after release', () => {
    render(<CarEditor car={base()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bulanıklaştır 2' }));
    const surface = screen.getByTestId('draw-surface');
    surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    const layer = surface.lastElementChild as HTMLElement;
    fireEvent.pointerDown(layer, { clientX: 20, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(layer, { clientX: 120, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(layer, { clientX: 120, clientY: 60, pointerId: 1 });
    const style = () => screen.getByTestId('draw-box').getAttribute('style');
    const before = style();
    fireEvent.pointerMove(layer, { clientX: 190, clientY: 95, pointerId: 1 });
    fireEvent.pointerMove(layer, { clientX: 190, clientY: 95, pointerId: 2 });
    expect(style()).toBe(before);
    // cancel also ends a drag
    fireEvent.pointerDown(layer, { clientX: 20, clientY: 10, pointerId: 3 });
    fireEvent.pointerMove(layer, { clientX: 60, clientY: 30, pointerId: 3 });
    fireEvent.pointerCancel(layer, { pointerId: 3 });
    const afterCancel = style();
    fireEvent.pointerMove(layer, { clientX: 150, clientY: 90, pointerId: 3 });
    expect(style()).toBe(afterCancel);
  });

  it('draws a rectangle with pointer events and posts index + normalised box; CAS conflict shows the retry text', async () => {
    reply(409, { error: 'conflict' });
    render(<CarEditor car={base()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bulanıklaştır 2' }));
    const surface = screen.getByTestId('draw-surface');
    surface.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100, right: 300, bottom: 150, x: 100, y: 50, toJSON: () => ({}) });
    const layer = surface.lastElementChild as HTMLElement;
    fireEvent.pointerDown(layer, { clientX: 120, clientY: 60, pointerId: 1 });
    fireEvent.pointerMove(layer, { clientX: 220, clientY: 110, pointerId: 1 });
    fireEvent.pointerUp(layer, { clientX: 220, clientY: 110, pointerId: 1 });
    expect(screen.getByTestId('draw-box')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Seçili alanı bulanıklaştır' }));
    expect(await screen.findByText('Fotoğraf başka bir işlemle değişti, tekrar deneyin')).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/cars/c1/photos/blur');
    const body = JSON.parse(init.body);
    expect(body.index).toBe(1);
    expect(body.box.x).toBeCloseTo(0.1);
    expect(body.box.y).toBeCloseTo(0.1);
    expect(body.box.w).toBeCloseTo(0.5);
    expect(body.box.h).toBeCloseTo(0.5);
    expect(refresh).toHaveBeenCalled();
  });
});

describe('delete draft', () => {
  it('is offered for drafts only', () => {
    const { unmount } = render(<CarEditor car={base()} />);
    expect(screen.getByRole('button', { name: 'Taslağı sil' })).toBeTruthy();
    unmount();
    render(<CarEditor car={base({ status: 'approved', price: 100_000, playDate: '2026-12-08', position: 1 })} />);
    expect(screen.queryByRole('button', { name: 'Taslağı sil' })).toBeNull();
  });

  it('asks first; cancelling sends nothing; confirming deletes and goes to /admin', async () => {
    render(<CarEditor car={base()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    reply(200, { ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, sil' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin'));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/cars/c1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('shows the error and stays when the server refuses', async () => {
    reply(409, { error: 'not_draft' });
    render(<CarEditor car={base()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, sil' }));
    expect(await screen.findByText('Yalnızca taslaklar silinebilir')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});
