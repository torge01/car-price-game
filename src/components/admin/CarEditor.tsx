'use client';

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ListingView } from "@/components/game/ListingView";
import { formatGuessInput, formatThousands, parseTLInput } from "@/lib/format";
import { parseLostOrPlain, splitPhotoWarnings, type PhotoWarningKind } from "@/lib/photoWarnings";
import { strings } from "@/lib/strings";
import { flagText } from "@/lib/textCheck";
import { MAX_APPROVE_PHOTOS } from "@/lib/specs";
import type { Box, CarSpecs, Mode, PublicCar } from "@/lib/types";
import { FlaggedText } from "./FlaggedText";
import { PhotoManager, type EditorPhoto } from "./PhotoManager";

const a = strings.admin;

export type EditorData = {
  id: string; status: "draft" | "approved" | "pulled"; title: string; city: string | null; district: string | null;
  listedOn: string | null; specs: CarSpecs; price: number | null; playDate: string | null;
  position: number | null; mode: Mode; photos: EditorPhoto[]; aiWarnings: string[]; guessCount: number; slotLocked: boolean;
};

const ERR = a.err as Record<string, string>;
const APPROVE_ERR = a.approveErr as Record<string, string>;
const EMPTY_FLAGS: ReturnType<typeof flagText> = [];

function describeWarning(w: string, storedIndex?: number): string {
  const lp = parseLostOrPlain(w);
  if (lp) {
    const n = String((storedIndex ?? lp.index) + 1);
    const text = {
      detect_failed: a.warnDetectFailed, photo_dropped: a.warnPhotoDropped,
      photo_skipped_timeout: a.warnPhotoSkipped, photo_failed: a.warnPhotoFailed,
    }[lp.kind];
    return text.replace("{n}", n);
  }
  if (w === "html_failed") return a.warnHtmlFailed;
  const tf = /^text_flagged:(title|city|district|description)$/.exec(w);
  if (tf) return a.warnTextFlagged.replace("{field}", a.fieldNames[tf[1] as keyof typeof a.fieldNames]);
  if (w.startsWith("text:")) return `${a.warnText}: ${w.slice(5)}`;
  return w;
}

const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));
const strOrNull = (s: string) => (s.trim() === "" ? null : s.trim());
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
      {label}
      {children}
    </label>
  );
}
const inputCls = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-normal text-neutral-900 disabled:bg-neutral-100";

export default function CarEditor({ car }: { car: EditorData }) {
  const router = useRouter();
  const [title, setTitle] = useState(car.title);
  const [city, setCity] = useState(car.city ?? "");
  const [district, setDistrict] = useState(car.district ?? "");
  const [listedOn, setListedOn] = useState(car.listedOn ?? "");
  const [priceText, setPriceText] = useState(car.price === null ? "" : formatThousands(car.price));
  const [playDate, setPlayDate] = useState(car.playDate ?? "");
  const [position, setPosition] = useState(car.position === null ? "" : String(car.position));
  const [specs, setSpecs] = useState({
    make: car.specs.make ?? "", series: car.specs.series ?? "", model: car.specs.model ?? "",
    condition: car.specs.condition ?? "", engineSize: car.specs.engineSize ?? "", warranty: car.specs.warranty ?? "",
    plateOrigin: car.specs.plateOrigin ?? "",
    heavyDamage: car.specs.heavyDamage === null ? "" : car.specs.heavyDamage ? "yes" : "no",
    year: car.specs.year?.toString() ?? "", km: car.specs.km?.toString() ?? "", fuel: car.specs.fuel ?? "",
    gearbox: car.specs.gearbox ?? "", color: car.specs.color ?? "", bodyType: car.specs.bodyType ?? "",
    enginePower: car.specs.enginePower ?? "", drivetrain: car.specs.drivetrain ?? "", sellerType: car.specs.sellerType ?? "",
    painted: car.specs.paintedParts.join(", "), changed: car.specs.changedParts.join(", "),
    damage: car.specs.damageRecordTL?.toString() ?? "",
    range: car.specs.range ?? "", fastChargeTime: car.specs.fastChargeTime ?? "",
  });
  const [mode, setMode] = useState<Mode>(car.mode);
  const [photos, setPhotos] = useState<EditorPhoto[]>(car.photos);
  const [syncedKey, setSyncedKey] = useState(car.photos.map((p) => p.path).join("|"));
  const [busy, setBusy] = useState<null | "save" | "approve" | "pull" | "delete">(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; lines: string[] } | null>(null);
  const [confirmPull, setConfirmPull] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Server photos changed (blur, save, refresh): take them over. Local reorder/remove is kept until then.
  const serverKey = car.photos.map((p) => p.path).join("|");
  if (serverKey !== syncedKey) {
    setSyncedKey(serverKey);
    setPhotos(car.photos);
  }

  const parsedPrice = priceText.trim() === "" ? null : parseTLInput(priceText);
  const price = parsedPrice && parsedPrice.ok ? parsedPrice.value : null;
  const priceLocked = car.guessCount > 0;

  const onPriceChange = (raw: string) => setPriceText((prev) => formatGuessInput(raw, prev));

  const flagsOf = (text: string) => (text ? flagText(text, price) : EMPTY_FLAGS);
  const shortFlags = { title: flagsOf(title), city: flagsOf(city), district: flagsOf(district) };

  const split = useMemo(() => splitPhotoWarnings(car.aiWarnings, car.photos.length), [car.aiWarnings, car.photos.length]);
  const localWarnings = useMemo(() => {
    // Warnings are keyed by the saved order; show them on the same photo wherever it sits locally.
    const m = new Map<number, PhotoWarningKind[]>();
    split.perPhoto.forEach((kinds, savedIdx) => {
      const path = car.photos[savedIdx]?.path;
      const i = photos.findIndex((p) => p.path === path);
      if (i >= 0) m.set(i, kinds);
    });
    return m;
  }, [split, car.photos, photos]);
  const photosDirty = photos.map((p) => p.path).join("|") !== serverKey;

  const specsObj = (): CarSpecs => ({
    make: strOrNull(specs.make), series: strOrNull(specs.series), model: strOrNull(specs.model),
    condition: strOrNull(specs.condition), engineSize: strOrNull(specs.engineSize), warranty: strOrNull(specs.warranty),
    plateOrigin: strOrNull(specs.plateOrigin), heavyDamage: specs.heavyDamage === "" ? null : specs.heavyDamage === "yes",
    year: numOrNull(specs.year), km: numOrNull(specs.km), fuel: strOrNull(specs.fuel), gearbox: strOrNull(specs.gearbox),
    color: strOrNull(specs.color), bodyType: strOrNull(specs.bodyType), enginePower: strOrNull(specs.enginePower),
    drivetrain: strOrNull(specs.drivetrain), paintedParts: list(specs.painted), changedParts: list(specs.changed),
    damageRecordTL: numOrNull(specs.damage), sellerType: strOrNull(specs.sellerType),
    range: strOrNull(specs.range), fastChargeTime: strOrNull(specs.fastChargeTime),
  });

  const preview: PublicCar = {
    id: car.id, position: Number(position) || 1, title, city: strOrNull(city), district: strOrNull(district),
    listedOn: strOrNull(listedOn), specs: specsObj(), photos: photos.map((p) => p.url),
  };

  const fail = (lines: string[]) => setMessage({ kind: "error", lines });

  async function request(url: string, body: unknown, method = "POST"): Promise<{ status: number; json: Record<string, unknown> } | null> {
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
    } catch {
      fail([a.errNetwork]);
      return null;
    }
  }

  async function save(): Promise<boolean> {
    if (parsedPrice && !parsedPrice.ok) { fail([a.errPriceInvalid]); return false; }
    if ([specs.year, specs.km, specs.damage].some((s) => s.trim() !== "" && !Number.isFinite(numOrNull(s)))) { fail([a.errNumber]); return false; }
    const patch: Record<string, unknown> = {
      title, city: strOrNull(city), district: strOrNull(district), listedOn: strOrNull(listedOn), specs: specsObj(),
    };
    // Only what actually changed: the slot and the price are locked/guarded server-side.
    const newDate = strOrNull(playDate);
    const newPos = position === "" ? null : Number(position);
    if (newDate !== car.playDate) patch.playDate = newDate;
    if (newPos !== car.position) patch.position = newPos;
    if (mode !== car.mode) patch.mode = mode;
    if (!priceLocked && price !== car.price) {
      if (price === null && car.status !== "draft") { fail([a.errPriceInvalid]); return false; }
      patch.price = price; // null clears the price of a draft
    }
    if (photosDirty) patch.photos = photos.map(({ path, width, height }) => ({ path, width, height }));
    const r = await request(`/api/admin/cars/${car.id}`, patch, "PATCH");
    if (!r) return false;
    if (r.status === 200) { router.refresh(); return true; }
    const blocker = r.json.blocker as { title?: string } | undefined;
    fail([r.json.error === "slot_taken" && blocker?.title
      ? a.slotTakenBy.replace("{title}", blocker.title || a.untitled)
      : ERR[String(r.json.error)] ?? a.errGeneric]);
    if (r.json.error === "conflict") router.refresh();
    return false;
  }

  const onSave = async () => {
    setBusy("save"); setMessage(null);
    if (await save()) setMessage({ kind: "ok", lines: [a.saved] });
    setBusy(null);
  };

  const onApprove = async () => {
    setBusy("approve"); setMessage(null);
    try {
      if (!(await save())) return;
      const r = await request(`/api/admin/cars/${car.id}/approve`, {});
      if (!r) return;
      if (r.status === 200) { setMessage({ kind: "ok", lines: [a.approved] }); router.refresh(); return; }
      const errors = Array.isArray(r.json.errors) ? (r.json.errors as string[]) : [];
      fail(errors.length ? errors.map(approveError) : [ERR[String(r.json.error)] ?? a.errGeneric]);
    } finally {
      setBusy(null);
    }
  };

  const onPull = async () => {
    setConfirmPull(false); setBusy("pull"); setMessage(null);
    const r = await request(`/api/admin/cars/${car.id}/pull`, {});
    if (r) {
      if (r.status === 200) router.refresh();
      else fail([ERR[String(r.json.error)] ?? a.errGeneric]);
    }
    setBusy(null);
  };

  const onDelete = async () => {
    setConfirmDelete(false); setBusy("delete"); setMessage(null);
    const r = await request(`/api/admin/cars/${car.id}`, {}, "DELETE");
    if (r && r.status === 200) { router.push("/admin"); return; }
    if (r) fail([ERR[String(r.json.error)] ?? a.errGeneric]);
    setBusy(null);
  };

  const onBlur = async (index: number, box: Box): Promise<string | null> => {
    const r = await request(`/api/admin/cars/${car.id}/photos/blur`, { index, box });
    if (!r) return a.errNetwork;
    if (r.status === 200) { router.refresh(); return null; }
    if (r.status === 409) { router.refresh(); return a.photoConflict; }
    return a.photoBlurFailed;
  };

  const setSpec = (k: keyof typeof specs) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setSpecs({ ...specs, [k]: e.target.value });
  const overBy = photos.length - MAX_APPROVE_PHOTOS;
  const fill = (t: string, n: number) => t.replace("{n}", String(n)).replace("{max}", String(MAX_APPROVE_PHOTOS));
  function approveError(e: string): string {
    if (e === "too_many_photos" && overBy > 0) return fill(a.tooManyPhotosRemove, overBy);
    return APPROVE_ERR[e] ?? e;
  }
  const status = { draft: a.statusDraft, approved: a.statusApproved, pulled: a.statusPulled }[car.status];
  const warningLines = [
    ...[...split.perPhoto].flatMap(([i, kinds]) => kinds.map((k) => describeWarning(`${k}:0`, i))),
    ...split.general.map((w) => describeWarning(w)),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <p className="text-sm font-semibold text-neutral-600">{status}</p>

        {warningLines.length > 0 && (
          <section aria-label={a.warningsTitle} className="rounded-lg border border-amber-300 bg-amber-50 p-3">
            <h2 className="mb-1 text-sm font-bold text-amber-900">{a.warningsTitle}</h2>
            <ul className="list-disc pl-5 text-sm text-amber-900">
              {warningLines.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </section>
        )}

        <Field label={a.fieldTitle}>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {shortFlags.title.length > 0 && <FlaggedText text={title} flags={shortFlags.title} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label={a.fieldCity}>
            <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} />
          </Field>
          <Field label={a.fieldDistrict}>
            <input className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} />
          </Field>
        </div>
        {shortFlags.city.length > 0 && <FlaggedText text={city} flags={shortFlags.city} />}
        {shortFlags.district.length > 0 && <FlaggedText text={district} flags={shortFlags.district} />}
        <Field label={a.fieldListedOn}>
          <input type="date" className={inputCls} value={listedOn} onChange={(e) => setListedOn(e.target.value)} />
        </Field>

        <fieldset className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-3">
          <legend className="px-1 text-sm font-bold">{a.specsTitle}</legend>
          <Field label={strings.specMake}><input className={inputCls} value={specs.make} onChange={setSpec("make")} /></Field>
          <Field label={strings.specSeries}><input className={inputCls} value={specs.series} onChange={setSpec("series")} /></Field>
          <div className="col-span-2"><Field label={strings.specModel}><input className={inputCls} value={specs.model} onChange={setSpec("model")} /></Field></div>
          <Field label={strings.specYear}><input className={inputCls} inputMode="numeric" value={specs.year} onChange={setSpec("year")} /></Field>
          <Field label={strings.specKm}><input className={inputCls} inputMode="numeric" value={specs.km} onChange={setSpec("km")} /></Field>
          <Field label={strings.specFuel}><input className={inputCls} value={specs.fuel} onChange={setSpec("fuel")} /></Field>
          <Field label={strings.specGearbox}><input className={inputCls} value={specs.gearbox} onChange={setSpec("gearbox")} /></Field>
          <Field label={strings.specCondition}><input className={inputCls} value={specs.condition} onChange={setSpec("condition")} /></Field>
          <Field label={strings.specEngineSize}><input className={inputCls} value={specs.engineSize} onChange={setSpec("engineSize")} /></Field>
          <Field label={strings.specColor}><input className={inputCls} value={specs.color} onChange={setSpec("color")} /></Field>
          <Field label={strings.specBody}><input className={inputCls} value={specs.bodyType} onChange={setSpec("bodyType")} /></Field>
          <Field label={strings.specPower}><input className={inputCls} value={specs.enginePower} onChange={setSpec("enginePower")} /></Field>
          <Field label={strings.specDrive}><input className={inputCls} value={specs.drivetrain} onChange={setSpec("drivetrain")} /></Field>
          <Field label={strings.specRange}><input className={inputCls} value={specs.range} onChange={setSpec("range")} /></Field>
          <Field label={strings.specFastCharge}><input className={inputCls} value={specs.fastChargeTime} onChange={setSpec("fastChargeTime")} /></Field>
          <Field label={strings.specWarranty}><input className={inputCls} value={specs.warranty} onChange={setSpec("warranty")} /></Field>
          <Field label={strings.specHeavyDamage}>
            <select className={inputCls} value={specs.heavyDamage} onChange={setSpec("heavyDamage")}>
              <option value="">{a.heavyUnknown}</option>
              <option value="yes">{strings.yes}</option>
              <option value="no">{strings.no}</option>
            </select>
          </Field>
          <Field label={strings.specPlate}><input className={inputCls} value={specs.plateOrigin} onChange={setSpec("plateOrigin")} /></Field>
          <Field label={strings.specSeller}><input className={inputCls} value={specs.sellerType} onChange={setSpec("sellerType")} /></Field>
          <Field label={a.specDamageTL}><input className={inputCls} inputMode="numeric" value={specs.damage} onChange={setSpec("damage")} /></Field>
          <div className="col-span-2"><Field label={a.specPaintedList}><input className={inputCls} value={specs.painted} onChange={setSpec("painted")} /></Field></div>
          <div className="col-span-2"><Field label={a.specChangedList}><input className={inputCls} value={specs.changed} onChange={setSpec("changed")} /></Field></div>
        </fieldset>

        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">{a.photosTitle}</h2>
            <p data-testid="photo-count" className={`text-sm ${overBy > 0 ? "font-bold text-red-700" : "text-neutral-600"}`}>
              {fill(a.photoCount, photos.length)}
              {overBy > 0 && <> · {fill(a.photoOver, overBy)}</>}
            </p>
          </div>
          <PhotoManager photos={photos} onChange={setPhotos} warnings={localWarnings} dirty={photosDirty} onBlur={onBlur} />
        </section>

        <Field label={a.fieldPrice}>
          <div className="flex overflow-hidden rounded-xl border-2 border-green-600">
            <input
              type="text" inputMode="numeric" autoComplete="off" value={priceText} disabled={priceLocked}
              aria-invalid={parsedPrice && !parsedPrice.ok ? true : undefined}
              onChange={(e) => onPriceChange(e.target.value)}
              className="min-w-0 flex-1 px-3 py-3 text-lg font-bold outline-none disabled:bg-neutral-100"
            />
            <span className="bg-green-50 px-3 py-3 font-bold text-green-700">{strings.currencyTL}</span>
          </div>
        </Field>
        {priceLocked && <p className="text-xs text-neutral-600">{a.priceLockedHint}</p>}
        {parsedPrice && !parsedPrice.ok && <p role="alert" className="text-sm text-red-600">{a.errPriceInvalid}</p>}

        <Field label={a.modeLabel}>
          <select className={inputCls} value={mode} disabled={car.slotLocked} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="regular">{a.modeRegular}</option>
            <option value="zor">{a.modeZor}</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={a.fieldPlayDate}>
            <input type="date" className={inputCls} value={playDate} disabled={car.slotLocked} onChange={(e) => setPlayDate(e.target.value)} />
          </Field>
          <Field label={a.fieldPosition}>
            <select className={inputCls} value={position} disabled={car.slotLocked} onChange={(e) => setPosition(e.target.value)}>
              <option value="">{a.positionNone}</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
        </div>
        {car.slotLocked && <p className="text-xs text-neutral-600">{a.slotLockedHint}</p>}

        {message && (
          <div role={message.kind === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${message.kind === "error" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
            {message.lines.length > 1 ? <ul className="list-disc pl-5">{message.lines.map((l) => <li key={l}>{l}</li>)}</ul> : message.lines[0]}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onSave} disabled={busy !== null} className="rounded-xl border-2 border-neutral-800 px-5 py-3 font-bold disabled:opacity-50">
            {busy === "save" ? a.saving : a.save}
          </button>
          {car.status === "draft" && (
            <button type="button" onClick={onApprove} disabled={busy !== null} className="rounded-xl bg-green-600 px-5 py-3 font-bold text-white disabled:opacity-50">
              {busy === "approve" ? a.approving : a.approve}
            </button>
          )}
          {car.status === "draft" && (
            <button type="button" onClick={() => setConfirmDelete(true)} disabled={busy !== null} className="rounded-xl border-2 border-red-600 px-5 py-3 font-bold text-red-700 disabled:opacity-50">
              {busy === "delete" ? a.deleting : a.deleteDraft}
            </button>
          )}
          {car.status === "approved" && (
            <button type="button" onClick={() => setConfirmPull(true)} disabled={busy !== null} className="rounded-xl bg-red-600 px-5 py-3 font-bold text-white disabled:opacity-50">
              {a.pull}
            </button>
          )}
        </div>
      </div>

      <aside className="min-w-0">
        <h2 className="mb-2 text-sm font-bold">{a.previewTitle}</h2>
        <div className="overflow-hidden rounded-lg border border-neutral-300 lg:sticky lg:top-4">
          <ListingView car={preview} layout="stacked" />
        </div>
      </aside>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-label={a.deleteDraft} className="w-full max-w-sm rounded-xl bg-white p-5">
            <p className="mb-4">{a.deleteConfirm}</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg border px-4 py-2">{a.deleteNo}</button>
              <button type="button" onClick={onDelete} className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white">{a.deleteYes}</button>
            </div>
          </div>
        </div>
      )}

      {confirmPull && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-label={a.pull} className="w-full max-w-sm rounded-xl bg-white p-5">
            <p className="mb-4">{a.pullConfirm}</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setConfirmPull(false)} className="rounded-lg border px-4 py-2">{a.pullNo}</button>
              <button type="button" onClick={onPull} className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white">{a.pullYes}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
