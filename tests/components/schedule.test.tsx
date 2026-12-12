import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { Recent, Schedule } from '@/components/admin/Schedule';
import type { ScheduledCar } from '@/server/admin/cars';

afterEach(cleanup);
const car = (id: string, playDate: string, position: number, status: ScheduledCar['status'], title = `Araba ${id}`): ScheduledCar => ({
  id, title, mode: 'regular', status, playDate, position, photoCount: 2,
});

describe('Schedule', () => {
  it('lists each day\'s cars with position, title, status badge and an edit link', () => {
    const days = [
      { date: '2026-12-08', filled: 2, live: false, zorFilled: 0, zorLive: false },
      { date: '2026-12-09', filled: 0, live: false, zorFilled: 0, zorLive: false },
    ];
    render(<Schedule days={days} cars={[car('a', '2026-12-08', 1, 'approved'), car('b', '2026-12-08', 2, 'pulled'), car('c', '2026-12-08', 3, 'draft', '')]} />);
    const a = screen.getByRole('link', { name: /Araba a/ });
    expect(a.getAttribute('href')).toBe('/admin/cars/a');
    expect(a.textContent).toContain('onaylı');
    expect(screen.getByRole('link', { name: /Araba b/ }).textContent).toContain('yayından kaldırıldı');
    const c = screen.getByRole('link', { name: /Başlıksız/ });
    expect(c.textContent).toContain('taslak');
    expect(c.getAttribute('href')).toBe('/admin/cars/c');
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });
});

describe('Schedule: zor slots', () => {
  it('shows both counts and lists cars under Normal and Zor sub-headings; live follows the regular set', () => {
    const days = [{ date: '2026-12-08', filled: 5, live: true, zorFilled: 3, zorLive: false }];
    const z = { ...car('z', '2026-12-08', 1, 'approved', 'Zor araba'), mode: 'zor' as const };
    const { container } = render(<Schedule days={days} cars={[car('a', '2026-12-08', 1, 'approved'), z]} />);
    expect(screen.getByText(/^5\/5/)).toBeTruthy();
    expect(screen.getByText('Zor 3/5')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Normal' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Zor' })).toBeTruthy();
    expect(container.querySelector('li.bg-emerald-50')).toBeTruthy();
  });
  it('is not live when only the zor set is full', () => {
    const days = [{ date: '2026-12-08', filled: 2, live: false, zorFilled: 5, zorLive: true }];
    const { container } = render(<Schedule days={days} cars={[]} />);
    expect(container.querySelector('li.bg-emerald-50')).toBeNull();
  });
});

describe('Schedule: day mosaic', () => {
  const days = [
    { date: '2026-12-12', filled: 5, live: true, zorFilled: 0, zorLive: false },
    { date: '2026-12-13', filled: 5, live: true, zorFilled: 0, zorLive: false },
    { date: '2026-12-14', filled: 3, live: false, zorFilled: 0, zorLive: false },
  ];
  it('a ready day shows its phone mosaic, linked to the full image; a day being made says so; others nothing', () => {
    render(<Schedule days={days} cars={[]} mosaics={{
      '2026-12-12': { ready: true, url: 'https://x/photos/mosaic/2026-12-12/abc-tall.webp' },
      '2026-12-13': { ready: false, url: null },
    }} />);
    const img = screen.getByRole('img', { name: 'Başlangıç mozaiği 2026-12-12' });
    expect(img.getAttribute('src')).toBe('https://x/photos/mosaic/2026-12-12/abc-tall.webp');
    expect(img.closest('a')!.getAttribute('href')).toBe('https://x/photos/mosaic/2026-12-12/abc-tall.webp');
    expect(screen.getAllByText('Mozaik hazırlanıyor…')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Mozaiği yeniden oluştur' })).toHaveLength(2);
  });
});

describe('Recent', () => {
  it('groups played cars by day, newest day first, and links pulled ones too', () => {
    render(<Recent cars={[car('a', '2026-12-05', 1, 'approved'), car('b', '2026-12-06', 1, 'pulled')]} />);
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/admin/cars/b', '/admin/cars/a']);
    expect(links[0].textContent).toContain('yayından kaldırıldı');
  });
  it('says so when nothing was played', () => {
    render(<Recent cars={[]} />);
    expect(screen.getByText('Son 7 günde araba yok')).toBeTruthy();
  });
});
