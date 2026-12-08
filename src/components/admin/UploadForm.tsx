"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { strings } from "@/lib/strings";
import { ALLOWED_IMAGE_TYPES } from "@/lib/uploadTypes";

const MAX_PHOTOS = 20;
const t = strings.admin;

type Phase = "idle" | "uploading" | "creating" | "error";

export default function UploadForm() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const busy = phase === "uploading" || phase === "creating";

  function fail(message: string) {
    setError(message);
    setPhase("error");
  }

  function pick(list: FileList | File[]) {
    const all = Array.from(list);
    const images = all.filter((f) => ALLOWED_IMAGE_TYPES.includes(f.type));
    if (images.length !== all.length) return fail(t.uploadErrorType);
    if (images.length > MAX_PHOTOS) return fail(t.uploadErrorTooMany);
    setError(null);
    setPhase("idle");
    setFiles(images);
  }

  async function submit() {
    if (!files.length || busy) return;
    setError(null);
    setDone(0);
    setPhase("uploading");
    let uploads: { path: string; token: string }[];
    try {
      const res = await fetch("/api/admin/uploads/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ files: files.map((f) => ({ name: f.name, type: f.type })) }),
      });
      if (!res.ok) throw new Error("sign");
      uploads = (await res.json()).uploads;
      // Straight to Supabase storage (signed URL), never through a Next route body.
      const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      for (let i = 0; i < files.length; i++) {
        const { error: upErr } = await supabase.storage
          .from("uploads")
          .uploadToSignedUrl(uploads[i].path, uploads[i].token, files[i], { contentType: files[i].type });
        if (upErr) throw upErr;
        setDone(i + 1);
      }
    } catch {
      return fail(t.uploadErrorUpload);
    }
    setPhase("creating");
    try {
      const res = await fetch("/api/admin/cars", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ htmlPath: null, photoPaths: uploads.map((u) => u.path) }),
      });
      if (!res.ok) throw new Error("create");
      const { reviewUrl } = await res.json();
      router.push(reviewUrl);
    } catch {
      fail(t.uploadErrorCreate);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        disabled={busy}
        aria-label={t.photosLabel}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) pick(e.dataTransfer.files);
        }}
        className={`flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center ${
          over ? "border-emerald-600 bg-emerald-50" : "border-neutral-300 bg-white"
        }`}
      >
        <span className="text-lg font-semibold">{t.photosLabel}</span>
        <span className="text-sm text-neutral-500">
          {files.length ? t.photosSelected.replace("{n}", String(files.length)) : t.photosHint}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        multiple
        hidden
        data-testid="photo-input"
        onChange={(e) => {
          if (e.target.files) pick(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={submit}
        disabled={!files.length || busy}
        className="rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
      >
        {t.uploadStart}
      </button>
      <p role="status" className="min-h-6 text-sm text-neutral-600">
        {phase === "uploading" && t.uploadProgress.replace("{i}", String(done)).replace("{n}", String(files.length))}
        {phase === "creating" && t.uploadCreating}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
