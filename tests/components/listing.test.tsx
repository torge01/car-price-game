import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ListingView } from "@/components/game/ListingView";
import { PhotoGallery } from "@/components/game/PhotoGallery";
import type { PublicCar } from "@/lib/types";
import { EMPTY_SPECS } from "@/lib/specs";

afterEach(cleanup);

function makeCar(over: Partial<PublicCar["specs"]> = {}): PublicCar {
  return {
    id: "c1", position: 1, title: "Test Marka Model 1.6", city: "İstanbul", district: "Kadıköy",
    listedOn: "2026-12-05",
    specs: {
      ...EMPTY_SPECS, year: 2019, km: 98000, fuel: "Dizel", gearbox: "Otomatik", color: "Beyaz", bodyType: null,
      enginePower: null, drivetrain: null, paintedParts: ["kaput"], changedParts: [],
      damageRecordTL: 18500, sellerType: "Sahibinden", ...over,
    },
    photos: ["/a.webp", "/b.webp"],
  };
}

describe("ListingView", () => {
  it("renders title and km", () => {
    render(<ListingView car={makeCar()}><div /></ListingView>);
    expect(screen.getByText("Test Marka Model 1.6")).toBeTruthy();
    expect(screen.getByText("98.000")).toBeTruthy();
  });
  it("shows no fake price, no listing date and no description", () => {
    const { container } = render(<ListingView car={{ ...makeCar(), listedOn: "2026-12-01" } as PublicCar}><div>guess</div></ListingView>);
    expect(screen.queryByText("1.234.567 TL")).toBeNull();
    expect(screen.queryByText(/ilan tarihi/)).toBeNull();
    expect(container.textContent).not.toContain("Temiz");
    expect(screen.getByText("guess")).toBeTruthy();
  });
  it("pins the guess area to the bottom on phones", () => {
    render(<ListingView car={makeCar()}><div data-testid="g" /></ListingView>);
    expect(screen.getByTestId("g").parentElement!.className).toContain("sticky");
  });
  it("stacked layout has no large-screen grid or fixed height", () => {
    const { container } = render(<ListingView car={makeCar()} layout="stacked"><div /></ListingView>);
    expect(container.innerHTML).not.toMatch(/lg:grid-cols|lg:h-/);
  });
  it("shows Değişen: Yok when no changed parts", () => {
    render(<ListingView car={makeCar()}><div /></ListingView>);
    const row = screen.getByText("Değişen Parça").closest("tr")!;
    expect(row.textContent).toContain("Yok");
  });
  it("omits rows with null values", () => {
    render(<ListingView car={makeCar({ sellerType: null })}><div /></ListingView>);
    expect(screen.queryByText("Kimden")).toBeNull();
    expect(screen.queryByText("Kasa Tipi")).toBeNull();
  });
  it("shows optional rows when present", () => {
    render(<ListingView car={makeCar({ bodyType: "Sedan", enginePower: "120 HP", drivetrain: "Önden" })}><div /></ListingView>);
    expect(screen.getByText("Kasa Tipi")).toBeTruthy();
    expect(screen.getByText("Motor Gücü")).toBeTruthy();
    expect(screen.getByText("Çekiş")).toBeTruthy();
  });
});

const FULL = {
  make: "Porsche", series: "911", model: "Turbo", year: 2008, km: 123000, fuel: "Benzin", gearbox: "Otomatik",
  condition: "İkinci El", bodyType: "Coupe", enginePower: "480 hp", engineSize: "3600 cc", drivetrain: "4WD (Sürekli)",
  color: "Füme", warranty: "Hayır", heavyDamage: false, plateOrigin: "Türkiye (TR) Plakalı", sellerType: "Galeriden",
  paintedParts: [], changedParts: [], damageRecordTL: 5000, range: null, fastChargeTime: null,
};
const labels = (container: HTMLElement) => Array.from(container.querySelectorAll("tr td:first-child")).map((td) => td.textContent);
const rowOf = (label: string) => screen.getByText(label).closest("tr")!;

describe("ListingView detail rows", () => {
  it("lists the rows in the listing site's order", () => {
    const { container } = render(<ListingView car={{ ...makeCar(), specs: FULL }}><div /></ListingView>);
    expect(labels(container)).toEqual([
      "Marka", "Seri", "Model", "Yıl", "Yakıt", "Vites", "Araç Durumu", "KM", "Kasa Tipi", "Motor Gücü", "Motor Hacmi",
      "Çekiş", "Renk", "Servis Garantisi", "Ağır Hasar Kayıtlı", "Plaka / Uyruk", "Kimden", "Boyalı", "Değişen Parça", "Hasar kaydı",
    ]);
    expect(rowOf("Yakıt").textContent).toContain("Benzin");
    expect(rowOf("Vites").textContent).toContain("Otomatik");
  });
  it("shows ağır hasar Evet in bold yellow, with a warning sign", () => {
    render(<ListingView car={makeCar({ heavyDamage: true })}><div /></ListingView>);
    const row = rowOf("Ağır Hasar Kayıtlı");
    expect(row.textContent).toContain("Evet");
    expect(row.className).toContain("text-yellow-400");
    expect(row.className).toContain("font-bold");
  });
  it("shows ağır hasar Hayır like any other row", () => {
    render(<ListingView car={makeCar({ heavyDamage: false })}><div /></ListingView>);
    const row = rowOf("Ağır Hasar Kayıtlı");
    expect(row.textContent).toContain("Hayır");
    expect(row.className).not.toContain("text-red");
  });
  it("hides ağır hasar when unknown", () => {
    render(<ListingView car={makeCar({ heavyDamage: null })}><div /></ListingView>);
    expect(screen.queryByText("Ağır Hasar Kayıtlı")).toBeNull();
  });
  it("adds Menzil and Hızlı Şarj Süresi after Motor Gücü for an electric car", () => {
    const ev = { ...EMPTY_SPECS, fuel: "Elektrik", enginePower: "204 hp", range: "450 km", fastChargeTime: "30 dk" };
    const { container } = render(<ListingView car={{ ...makeCar(), specs: ev }}><div /></ListingView>);
    expect(labels(container)).toEqual(["Yakıt", "Motor Gücü", "Menzil", "Hızlı Şarj Süresi", "Boyalı", "Değişen Parça"]);
    expect(rowOf("Menzil").textContent).toContain("450 km");
    expect(rowOf("Hızlı Şarj Süresi").textContent).toContain("30 dk");
  });
  it("shows them for a plug-in hybrid (listed as Hibrit) and adds nothing for a regular hybrid", () => {
    const plugIn = { ...EMPTY_SPECS, fuel: "Hibrit", range: "60 km", fastChargeTime: "2 saat" };
    const { container, rerender } = render(<ListingView car={{ ...makeCar(), specs: plugIn }}><div /></ListingView>);
    expect(labels(container)).toEqual(["Yakıt", "Menzil", "Hızlı Şarj Süresi", "Boyalı", "Değişen Parça"]);
    rerender(<ListingView car={{ ...makeCar(), specs: { ...EMPTY_SPECS, fuel: "Hibrit" } }}><div /></ListingView>);
    expect(labels(container)).toEqual(["Yakıt", "Boyalı", "Değişen Parça"]);
  });
  it("never shows the electric rows for a fuel car, even if they were filled in", () => {
    const petrol = { ...EMPTY_SPECS, fuel: "Benzin", range: "450 km", fastChargeTime: "30 dk" };
    render(<ListingView car={{ ...makeCar(), specs: petrol }}><div /></ListingView>);
    expect(screen.queryByText("Menzil")).toBeNull();
    expect(screen.queryByText("Hızlı Şarj Süresi")).toBeNull();
  });
  it("shows only the filled rows of an old car", () => {
    const { container } = render(<ListingView car={{ ...makeCar(), specs: { ...EMPTY_SPECS, year: 2015 } }}><div /></ListingView>);
    expect(labels(container)).toEqual(["Yıl", "Boyalı", "Değişen Parça"]);
  });
});

describe("PhotoGallery", () => {
  const photos = Array.from({ length: 14 }, (_, i) => `/p${i + 1}.webp`);
  it("renders only current and next images and navigates", () => {
    const { container } = render(<PhotoGallery photos={photos} />);
    let imgs = container.querySelectorAll("img");
    expect(imgs.length).toBe(2);
    expect(imgs[0].getAttribute("src")).toBe("/p1.webp");
    expect(screen.getByText("1 / 14")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /sonraki/i }));
    imgs = container.querySelectorAll("img");
    expect(imgs.length).toBe(2);
    expect(imgs[0].getAttribute("src")).toBe("/p2.webp");
    expect(imgs[1].getAttribute("src")).toBe("/p3.webp");
    expect(screen.getByText("2 / 14")).toBeTruthy();
  });
  it("shows the whole photo (tall phone shots are not cropped) over a blurred copy of itself", () => {
    const { container } = render(<PhotoGallery photos={photos} />);
    const shown = container.querySelectorAll("img")[0];
    expect(shown.className).toContain("object-contain");
    expect(shown.className).not.toContain("object-cover");
    const backdrop = container.querySelector("[data-backdrop]") as HTMLElement;
    expect(backdrop.getAttribute("aria-hidden")).toBe("true");
    expect(backdrop.style.backgroundImage).toContain("/p1.webp");
    fireEvent.click(screen.getByRole("button", { name: /sonraki/i }));
    expect((container.querySelector("[data-backdrop]") as HTMLElement).style.backgroundImage).toContain("/p2.webp");
  });
  it("handles 0 and 1 photos", () => {
    const { container, rerender } = render(<PhotoGallery photos={[]} />);
    expect(container.querySelectorAll("img").length).toBe(0);
    rerender(<PhotoGallery photos={["/x.webp"]} />);
    expect(container.querySelectorAll("img").length).toBe(1);
    expect(screen.queryByRole("button", { name: /sonraki/i })).toBeNull();
  });
});
