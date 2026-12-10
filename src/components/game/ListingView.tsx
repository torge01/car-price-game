import type { PublicCar } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatThousands, formatTL } from "@/lib/format";
import { PhotoGallery } from "./PhotoGallery";
import { isChargeable } from "@/lib/specs";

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
    <article className={`w-full bg-white text-slate-900${wide ? " lg:grid lg:h-[calc(100dvh-var(--topbar-h))] lg:grid-cols-[3fr_2fr]" : ""}`}>
      <PhotoGallery photos={car.photos} className={`h-60 sm:h-80${wide ? " max-h-[45dvh] lg:h-full lg:max-h-none" : ""}`} />
      <div className={`flex min-h-0 flex-col${wide ? " lg:h-full" : ""}`}>
        <h2 className="px-4 pt-3 pb-1 text-lg font-bold break-words">{car.title}</h2>
        {place && <p className="px-4 pb-2 text-sm text-slate-500">{place}</p>}
        <div className={`flex-1${wide ? " lg:overflow-y-auto" : ""}`}>
          <table className="mx-4 my-2 w-[calc(100%-2rem)] border-collapse text-sm">
            <tbody>
              {rows
                .filter(([, v]) => v !== null)
                .map(([label, value, danger]) => (
                  <tr key={label} className={`border-b border-slate-100${danger ? " text-red-700 font-bold" : ""}`}>
                    <td className={`py-1.5 w-[45%] align-top ${danger ? "" : "text-slate-500"}`}>{label}</td>
                    <td className="py-1.5 break-words">{value}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {children && <div className={`sticky bottom-0 border-t border-slate-200 bg-white${wide ? " lg:static" : ""}`}>{children}</div>}
      </div>
    </article>
  );
}
