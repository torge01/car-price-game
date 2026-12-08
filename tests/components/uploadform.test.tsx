import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const push = vi.fn();
const uploadToSignedUrl = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl }) } }) }));

import UploadForm from "@/components/admin/UploadForm";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  push.mockReset();
  uploadToSignedUrl.mockReset();
});

const img = (n: string) => new File(["x"], n, { type: "image/jpeg" });

describe("UploadForm", () => {
  it("uploads each file to its signed url, creates the draft and navigates", async () => {
    uploadToSignedUrl.mockResolvedValue({ error: null });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ uploads: [{ path: "p1", token: "t1" }, { path: "p2", token: "t2" }] }))
      .mockResolvedValueOnce(Response.json({ carId: "c", reviewUrl: "http://x/admin/cars/c" }));
    vi.stubGlobal("fetch", fetchMock);
    render(<UploadForm />);
    expect(screen.getByRole("button", { name: "Fotoğraflar" })).toBeTruthy();
    fireEvent.change(screen.getByTestId("photo-input"), { target: { files: [img("a.jpg"), img("b.jpg")] } });
    fireEvent.click(screen.getByRole("button", { name: /Yükle/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("http://x/admin/cars/c"));
    expect(uploadToSignedUrl.mock.calls.map((c) => [c[0], c[1]])).toEqual([["p1", "t1"], ["p2", "t2"]]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ htmlPath: null, photoPaths: ["p1", "p2"] });
    // only the two JSON API calls go through Next, never file bodies
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["/api/admin/uploads/sign", "/api/admin/cars"]);
  });

  it("rejects non-images and more than 20 files", () => {
    render(<UploadForm />);
    const input = screen.getByTestId("photo-input");
    fireEvent.change(input, { target: { files: [new File(["x"], "a.pdf", { type: "application/pdf" })] } });
    expect(screen.getByRole("alert").textContent).toMatch(/fotoğraf/i);
    fireEvent.change(input, { target: { files: Array.from({ length: 21 }, (_, i) => img(`${i}.jpg`)) } });
    expect(screen.getByRole("alert").textContent).toMatch(/20/);
  });

  it("rejects HEIC/GIF/SVG with the type error", () => {
    render(<UploadForm />);
    for (const type of ["image/heic", "image/gif", "image/svg+xml"]) {
      fireEvent.change(screen.getByTestId("photo-input"), { target: { files: [new File(["x"], "a", { type })] } });
      expect(screen.getByRole("alert").textContent).toMatch(/Yalnızca/);
    }
  });

  it("shows an upload error and does not navigate", async () => {
    uploadToSignedUrl.mockResolvedValue({ error: new Error("no") });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ uploads: [{ path: "p1", token: "t1" }] })));
    render(<UploadForm />);
    fireEvent.change(screen.getByTestId("photo-input"), { target: { files: [img("a.jpg")] } });
    fireEvent.click(screen.getByRole("button", { name: /Yükle/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Yükleme/));
    expect(push).not.toHaveBeenCalled();
  });
});
