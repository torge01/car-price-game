import type { PublicCar } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatThousands, formatTL, formatTurkishDate } from "@/lib/format";
import { PhotoGallery } from "./PhotoGallery";

export const FAKE_PRICE_TEXT = "1.234.567 TL";

function parts(list: string[]): string {
  if (list.length === 0) return strings.none;
  return `${list.length} ${strings.partsSuffix} (${list.join(", ")})`;
}

export function ListingView({ car }: { car: PublicCar }) {
  const s = car.specs;
  const place = [car.city, car.district].filter(Boolean).join(" / ");
  const date = car.listedOn ? `${strings.listedOn} ${formatTurkishDate(car.listedOn)}` : "";
  const sub = [place, date].filter(Boolean).join(" · ");
  const fuelGear = [s.fuel, s.gearbox].filter(Boolean).join(" / ");

  const rows: [string, string | null][] = [
    [strings.specYear, s.year != null ? String(s.year) : null],
    [strings.specKm, s.km != null ? formatThousands(s.km) : null],
    [strings.specFuelGearbox, fuelGear || null],
    [strings.specColor, s.color],
    [strings.specBody, s.bodyType],
    [strings.specPower, s.enginePower],
    [strings.specDrive, s.drivetrain],
    [strings.specPainted, parts(s.paintedParts)],
    [strings.specChanged, parts(s.changedParts)],
    [strings.specDamage, s.damageRecordTL != null ? formatTL(s.damageRecordTL) : null],
    [strings.specSeller, s.sellerType],
  ];

  return (
    <article className="w-full max-w-md mx-auto bg-white text-neutral-900">
      <PhotoGallery photos={car.photos} />
      <h2 className="px-4 pt-3 pb-1 text-base font-bold break-words">{car.title}</h2>
      {sub && <p className="px-4 pb-2 text-xs text-neutral-500">{sub}</p>}
      <p aria-hidden="true" className="mx-4 my-1 text-[22px] font-extrabold text-red-700 blur-[7px] select-none">
        {FAKE_PRICE_TEXT}
      </p>
      <table className="w-[calc(100%-2rem)] mx-4 my-2 border-collapse text-[12.5px]">
        <tbody>
          {rows
            .filter(([, v]) => v !== null)
            .map(([label, value]) => (
              <tr key={label} className="border-b border-neutral-100">
                <td className="py-1.5 w-[45%] text-neutral-500 align-top">{label}</td>
                <td className="py-1.5 break-words">{value}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {car.description && (
        <p className="mx-4 my-2 rounded-lg bg-neutral-50 px-2.5 py-2 text-xs leading-snug text-neutral-600 whitespace-pre-line break-words">
          {car.description}
        </p>
      )}
    </article>
  );
}
