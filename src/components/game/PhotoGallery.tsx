'use client';

import { useRef, useState } from "react";
import { strings } from "@/lib/strings";

// Buttons and counter from the owner's v0 design (branch v0/guess-screen-gearbox): glass circles with chevrons on the
// dark screen, a fade into the page at the bottom on phones.
function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
      <path d={direction === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} fill="none" stroke="currentColor"
        strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const glass = "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-night/60 text-white backdrop-blur-md transition-opacity hover:bg-night/80 focus-visible:outline-2 focus-visible:outline-yellow-400 disabled:opacity-0";

export function PhotoGallery({ photos, className = "h-60 sm:h-80" }: { photos: string[]; className?: string }) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const n = photos.length;

  if (n === 0) {
    return <div className={`${className} w-full bg-panel`} />;
  }

  const go = (d: number) => setIndex((i) => Math.min(n - 1, Math.max(0, i + d)));
  const visible = [index, index + 1].filter((i) => i < n);

  return (
    <div
      className={`relative w-full overflow-hidden bg-panel ${className}`}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
      tabIndex={0}
    >
      {/* Photos come in any shape (upright phone shots too): show each one whole, and fill the
          spare space with a soft blurred copy of the same photo instead of cropping it. */}
      <div
        data-backdrop
        aria-hidden="true"
        className="absolute inset-0 scale-110 bg-cover bg-center opacity-70 blur-xl"
        style={{ backgroundImage: `url("${photos[index]}")` }}
      />
      {visible.map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={photos[i]}
          alt={`${strings.photoAlt} ${i + 1} / ${n}`}
          className={i === index ? "relative h-full w-full object-contain" : "hidden"}
          draggable={false}
        />
      ))}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-night/80 to-transparent lg:hidden" />
      {n > 1 && (
        <>
          <button type="button" aria-label={strings.prevPhoto} onClick={() => go(-1)} disabled={index === 0} className={`${glass} left-3`}>
            <Chevron direction="left" />
          </button>
          <button type="button" aria-label={strings.nextPhoto} onClick={() => go(1)} disabled={index === n - 1} className={`${glass} right-3`}>
            <Chevron direction="right" />
          </button>
        </>
      )}
      <span className="absolute bottom-3 right-3 rounded-full border border-hairline bg-night/70 px-3 py-1 text-xs font-bold tabular-nums text-white backdrop-blur-md">
        {index + 1} / {n}
      </span>
    </div>
  );
}
