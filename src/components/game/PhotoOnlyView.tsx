import type { PhotoCar } from "@/lib/types";
import { strings } from "@/lib/strings";
import { PhotoGallery } from "./PhotoGallery";

// Zor mode: only the photos and a hint. No title, no details. Children hold the guess box.
export function PhotoOnlyView({ car, children }: { car: PhotoCar; children?: React.ReactNode }) {
  return (
    <article className="w-full bg-night text-white">
      <PhotoGallery photos={car.photos} className="h-60 sm:h-96" />
      <p className="px-4 pt-4 text-center text-sm font-semibold text-indigo-200">{strings.zorHint}</p>
      {children && <div className="mt-4 border-t border-hairline">{children}</div>}
    </article>
  );
}
