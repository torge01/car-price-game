export type CarSpecs = {
  make: string | null; series: string | null; model: string | null;
  year: number | null; km: number | null; fuel: string | null; gearbox: string | null;
  condition: string | null; bodyType: string | null; enginePower: string | null; engineSize: string | null;
  drivetrain: string | null; color: string | null; warranty: string | null; heavyDamage: boolean | null;
  plateOrigin: string | null; sellerType: string | null;
  paintedParts: string[]; changedParts: string[]; damageRecordTL: number | null;
};
export type PublicCar = {
  id: string; position: number; title: string; city: string | null;
  district: string | null; listedOn: string | null; specs: CarSpecs;
  description: string; photos: string[]; // public URLs, in order
};
export type GuessHistogram = { bins: number[]; dots: number[] | null; youPos: number; total: number };
export type CarReveal = {
  carId: string; price: number; guess: number; multiplier: number;
  histogram: GuessHistogram; closerThanPct: number | null;
};
export type DayResults = {
  score: number; betterThanPct: number | null; players: number;
  histogram: { bins: number[]; youPos: number };
  perCar: { position: number; title: string; multiplier: number }[];
};
export type TodayState =
  | { status: 'not_live'; date: string }
  | { status: 'live'; date: string; cars: PublicCar[]; reveals: CarReveal[]; results: DayResults | null };
export type Box = { x: number; y: number; w: number; h: number }; // all 0..1, relative to image
