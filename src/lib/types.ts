export type CarSpecs = {
  make: string | null; series: string | null; model: string | null;
  year: number | null; km: number | null; fuel: string | null; gearbox: string | null;
  condition: string | null; bodyType: string | null; enginePower: string | null; engineSize: string | null;
  drivetrain: string | null; color: string | null; warranty: string | null; heavyDamage: boolean | null;
  plateOrigin: string | null; sellerType: string | null;
  /** Electric cars and plug-in hybrids only (shown when Yakıt is Elektrik or Hibrit): Menzil and Hızlı Şarj Süresi, as written on the listing. */
  range: string | null; fastChargeTime: string | null;
  paintedParts: string[]; changedParts: string[]; damageRecordTL: number | null;
};
export type Mode = 'regular' | 'zor';

/** One set (regular or zor) of a past day on the archive shelf. */
export type ShelfSet = { status: 'open' } | { status: 'progress'; done: number; total: number } | { status: 'finished'; score: number };
/** One shelf row; null means that set was not live. */
export type ShelfDay = { date: string; regular: ShelfSet | null; zor: ShelfSet | null };
/** What zor mode sends before a guess: the photos (public URLs, in order) and nothing else. */
export type PhotoCar = { id: string; position: number; photos: string[] };
export type PublicCar = PhotoCar & {
  title: string; city: string | null;
  district: string | null; listedOn: string | null; specs: CarSpecs;
};
export type GuessHistogram = { bins: number[]; dots: number[] | null; youPos: number; total: number };
export type CarReveal = {
  carId: string; title: string; price: number; guess: number; multiplier: number;
  histogram: GuessHistogram; rank: number | null;
};
export type DayResults = {
  score: number; rank: number | null; players: number;
  histogram: { bins: number[]; youPos: number };
  perCar: { position: number; title: string; multiplier: number; guess: number; price: number }[];
};
/** `resultsOnDay` (archive only): every guess behind `results` was made on the day, so they are the stored on-day result, not a late play. */
export type TodayState =
  | { status: 'not_live'; date: string; mode: Mode }
  | { status: 'live'; date: string; mode: 'regular'; cars: PublicCar[]; reveals: CarReveal[]; results: DayResults | null; mosaic: DayMosaic | null; resultsOnDay?: boolean }
  | { status: 'live'; date: string; mode: 'zor'; cars: PhotoCar[]; reveals: CarReveal[]; results: DayResults | null; mosaic: null; resultsOnDay?: boolean };
/** Where the day's start-screen mosaic images are (`<base>-tall.webp` …) and the photo its zoom starts from. */
export type DayMosaic = { base: string; start: string };
export type Box = { x: number; y: number; w: number; h: number }; // all 0..1, relative to image
