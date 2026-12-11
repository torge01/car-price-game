import type { PublicCar } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatThousands, formatTL } from "@/lib/format";
import { PhotoGallery } from "./PhotoGallery";
import { isChargeable } from "@/lib/specs";
import { CountUp } from "./guess/CountUp";

// Dark look from the owner's v0 design (branch v0/guess-screen-gearbox): photos, title with a pin, the details in
// an indigo card with hairline rows, the must-see row in yellow with a warning sign, and a staggered entrance
// (photos, title, details, then the numbers count up).
const MOTION = { title: 80, details: 160, numbers: 640, countDuration: 700 } as const;
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as React.CSSProperties;

function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
      <path d="M8 14.5s4.5-4.1 4.5-7.7A4.5 4.5 0 0 0 3.5 6.8c0 3.6 4.5 7.7 4.5 7.7Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="6.8" r="1.6" fill="currentColor" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 16 16" className="fx-pop mt-1 size-4 shrink-0" aria-hidden="true">
      <path d="M8 1.75 15 14H1L8 1.75Z" fill="currentColor" />
      <path d="M8 6v3.5" stroke="#1e1b4b" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r="0.9" fill="#1e1b4b" />
    </svg>
  );
}

function parts(list: string[]): string {
  if (list.length === 0) return strings.none;
  return `${list.length} ${strings.partsSuffix} (${list.join(", ")})`;
}

export function ListingView({ car, children, layout = "game" }: { car: PublicCar; children?: React.ReactNode; layout?: "game" | "stacked" }) {
  // "stacked" keeps the phone layout at every width (admin preview in a narrow column).
  const wide = layout === "game";
  const s = car.specs;
  const place = [car.city, car.district].filter(Boolean).join(" / ");
  const ev = isChargeable(s.fuel);

  // Same rows, same order as the listing site; `danger` marks a row the player must not miss.
  // `count`: the number in the value counts up as the screen appears.
  const counted = new Set<string>([strings.specKm, strings.specPower, strings.specEngineSize]);
  const rows: [string, string | null, boolean?][] = [
    [strings.specMake, s.make],
    [strings.specSeries, s.series],
    [strings.specModel, s.model],
    [strings.specYear, s.year != null ? String(s.year) : null],
    [strings.specFuel, s.fuel],
    [strings.specGearbox, s.gearbox],
    [strings.specCondition, s.condition],
    [strings.specKm, s.km != null ? formatThousands(s.km) : null],
    [strings.specBody, s.bodyType],
    [strings.specPower, s.enginePower],
    // Electric cars and plug-in hybrids only: how far it goes on battery and how fast it charges.
    [strings.specRange, ev ? s.range : null],
    [strings.specFastCharge, ev ? s.fastChargeTime : null],
    [strings.specEngineSize, s.engineSize],
    [strings.specDrive, s.drivetrain],
    [strings.specColor, s.color],
    [strings.specWarranty, s.warranty],
    [strings.specHeavyDamage, s.heavyDamage == null ? null : s.heavyDamage ? strings.yes : strings.no, s.heavyDamage === true],
    [strings.specPlate, s.plateOrigin],
    [strings.specSeller, s.sellerType],
    [strings.specPainted, parts(s.paintedParts)],
    [strings.specChanged, parts(s.changedParts)],
    [strings.specDamage, s.damageRecordTL != null ? formatTL(s.damageRecordTL) : null],
  ];

  return (
    <article className={`w-full bg-night text-white${wide ? " lg:grid lg:h-[calc(100dvh-var(--topbar-h))] lg:grid-cols-[3fr_2fr] lg:gap-x-8 lg:overflow-hidden" : ""}`}>
      <PhotoGallery photos={car.photos} className={`fx-rise h-60 sm:h-80${wide ? " max-h-[45dvh] lg:h-full lg:max-h-none" : ""}`} />
      <div className={`flex min-h-0 flex-col${wide ? " lg:h-full" : ""}`}>
        <div className="fx-rise flex flex-col gap-1 px-4 pb-2 pt-4" style={delay(MOTION.title)}>
          <h2 className="break-words text-xl font-bold leading-tight text-balance">{car.title}</h2>
          {place && (
            <p className="flex items-center gap-1 text-sm leading-5 text-indigo-200">
              <PinIcon />
              <span className="min-w-0 truncate">{place}</span>
            </p>
          )}
        </div>
        <div className={`flex-1 px-4 pb-6 pt-2${wide ? " lg:overflow-y-auto" : ""}`}>
          <div className="fx-rise card-surface rounded-3xl px-4 py-1" style={delay(MOTION.details)}>
            <table className="w-full border-collapse text-sm">
              <tbody>
                {rows
                  .filter(([, v]) => v !== null)
                  .map(([label, value, danger], i) => (
                    <tr key={label}
                      className={`${i > 0 ? "border-t border-hairline" : ""}${danger ? " bg-yellow-400/10 font-bold text-yellow-400" : ""}`}>
                      <td className={`w-[42%] py-3 pr-4 align-top leading-6 ${danger ? "pl-2" : "text-indigo-200"}`}>{label}</td>
                      <td className={`py-3 leading-6 ${danger ? "pr-2" : "font-medium"}`}>
                        <span className="flex min-w-0 gap-2">
                          {danger && <WarningIcon />}
                          <span className="min-w-0 break-words text-pretty tabular-nums">
                            {counted.has(label) ? <CountUp value={value!} delay={MOTION.numbers} duration={MOTION.countDuration} /> : value}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
        {children && (
          <div className={`sticky bottom-0 z-10 border-t border-hairline bg-night/90 backdrop-blur-md${wide ? " lg:static lg:border-t-0 lg:bg-transparent lg:backdrop-blur-none" : ""}`}>
            {children}
          </div>
        )}
      </div>
    </article>
  );
}
