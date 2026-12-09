import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ListingView, FAKE_PRICE_TEXT } from "@/components/game/ListingView";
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
    description: "Temiz araç.",
    photos: ["/a.webp", "/b.webp"],
  };
}

describe("ListingView", () => {
  it("renders title and km", () => {
    render(<ListingView car={makeCar()} />);
    expect(screen.getByText("Test Marka Model 1.6")).toBeTruthy();
    expect(screen.getByText("98.000")).toBeTruthy();
  });
  it("shows the fake price blurred and aria-hidden", () => {
    render(<ListingView car={makeCar()} />);
    const el = screen.getByText(FAKE_PRICE_TEXT);
    expect(FAKE_PRICE_TEXT).toBe("1.234.567 TL");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.className).toContain("blur");
  });
  it("shows Değişen: Yok when no changed parts", () => {
    render(<ListingView car={makeCar()} />);
    const row = screen.getByText("Değişen").closest("tr")!;
    expect(row.textContent).toContain("Yok");
  });
  it("omits rows with null values", () => {
    render(<ListingView car={makeCar({ sellerType: null })} />);
    expect(screen.queryByText("Kimden")).toBeNull();
    expect(screen.queryByText("Kasa Tipi")).toBeNull();
  });
  it("shows optional rows when present", () => {
    render(<ListingView car={makeCar({ bodyType: "Sedan", enginePower: "120 HP", drivetrain: "Önden" })} />);
    expect(screen.getByText("Kasa Tipi")).toBeTruthy();
    expect(screen.getByText("Motor Gücü")).toBeTruthy();
    expect(screen.getByText("Çekiş")).toBeTruthy();
  });
});

const FULL = {
  make: "Porsche", series: "911", model: "Turbo", year: 2008, km: 123000, fuel: "Benzin", gearbox: "Otomatik",
  condition: "İkinci El", bodyType: "Coupe", enginePower: "480 hp", engineSize: "3600 cc", drivetrain: "4WD (Sürekli)",
  color: "Füme", warranty: "Hayır", heavyDamage: false, plateOrigin: "Türkiye (TR) Plakalı", sellerType: "Galeriden",
  paintedParts: [], changedParts: [], damageRecordTL: 5000,
};
const labels = (container: HTMLElement) => Array.from(container.querySelectorAll("tr td:first-child")).map((td) => td.textContent);
const rowOf = (label: string) => screen.getByText(label).closest("tr")!;

describe("ListingView detail rows", () => {
  it("lists the rows in the listing site's order", () => {
    const { container } = render(<ListingView car={{ ...makeCar(), specs: FULL }} />);
    expect(labels(container)).toEqual([
      "Marka", "Seri", "Model", "Yıl", "Yakıt", "Vites", "Araç Durumu", "KM", "Kasa Tipi", "Motor Gücü", "Motor Hacmi",
      "Çekiş", "Renk", "Servis Garantisi", "Ağır Hasar Kayıtlı", "Plaka / Uyruk", "Kimden", "Boyalı", "Değişen", "Hasar kaydı",
    ]);
    expect(rowOf("Yakıt").textContent).toContain("Benzin");
    expect(rowOf("Vites").textContent).toContain("Otomatik");
  });
  it("shows ağır hasar Evet in bold red", () => {
    render(<ListingView car={makeCar({ heavyDamage: true })} />);
    const row = rowOf("Ağır Hasar Kayıtlı");
    expect(row.textContent).toContain("Evet");
    expect(row.className).toContain("text-red-700");
    expect(row.className).toContain("font-bold");
  });
  it("shows ağır hasar Hayır like any other row", () => {
    render(<ListingView car={makeCar({ heavyDamage: false })} />);
    const row = rowOf("Ağır Hasar Kayıtlı");
    expect(row.textContent).toContain("Hayır");
    expect(row.className).not.toContain("text-red");
  });
  it("hides ağır hasar when unknown", () => {
    render(<ListingView car={makeCar({ heavyDamage: null })} />);
    expect(screen.queryByText("Ağır Hasar Kayıtlı")).toBeNull();
  });
  it("shows only the filled rows of an old car", () => {
    const { container } = render(<ListingView car={{ ...makeCar(), specs: { ...EMPTY_SPECS, year: 2015 } }} />);
    expect(labels(container)).toEqual(["Yıl", "Boyalı", "Değişen"]);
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
  it("handles 0 and 1 photos", () => {
    const { container, rerender } = render(<PhotoGallery photos={[]} />);
    expect(container.querySelectorAll("img").length).toBe(0);
    rerender(<PhotoGallery photos={["/x.webp"]} />);
    expect(container.querySelectorAll("img").length).toBe(1);
    expect(screen.queryByRole("button", { name: /sonraki/i })).toBeNull();
  });
});
