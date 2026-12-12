import type { CarReveal, DayResults, PublicCar, TodayState } from "@/lib/types";
import { EMPTY_SPECS } from "@/lib/specs";

export const specs = {
  ...EMPTY_SPECS,
  year: 2019, km: 98000, fuel: "Dizel", gearbox: "Otomatik", color: "Beyaz", bodyType: null,
  enginePower: null, drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null,
};
export const car = (n: number): PublicCar => ({
  id: `car-${n}`, position: n, title: `Test Araba ${n}`, city: "İstanbul", district: null,
  listedOn: null, specs, photos: [],
});
export const cars = [1, 2, 3].map(car);

export const reveal = (n: number, price: number, guess: number, m: number): CarReveal => ({
  carId: `car-${n}`, title: `Test Araba ${n}`, price, guess, multiplier: m,
  histogram: { bins: new Array(40).fill(1), dots: null, youPos: 0.47, total: 40 },
  rank: 4,
});
export const results: DayResults = {
  score: 1.31, rank: 532, players: 2418,
  histogram: { bins: new Array(30).fill(2), youPos: 0.15 },
  perCar: [
    { position: 1, title: "Test Araba 1", multiplier: 1.09, guess: 800000, price: 850000 },
    { position: 2, title: "Test Araba 2", multiplier: 1.18, guess: 800000, price: 850000 },
    { position: 3, title: "Test Araba 3", multiplier: 1.62, guess: 800000, price: 850000 },
  ],
};
export const live = (over: Partial<Extract<TodayState, { status: "live"; mode: "regular" }>> = {}): TodayState => ({
  status: "live", date: "2026-12-07", mode: "regular", cars, reveals: [], results: null, mosaic: null, ...over,
});

