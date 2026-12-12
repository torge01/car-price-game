'use client';

import { useEffect, useRef, useState } from "react";
import { formatGuessInput, parseTLInput } from "@/lib/format";
import { strings } from "@/lib/strings";

const ERRORS = {
  empty: strings.errorEmpty,
  invalid: strings.errorInvalid,
  too_small: strings.errorTooSmall,
  too_large: strings.errorTooLarge,
} as const;

export function GuessBox({ onSubmit, disabled }: { onSubmit: (value: number) => void | Promise<unknown>; disabled: boolean }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // `busy` locks the box while an onSubmit promise is pending. The ref guards
  // against a second click landing before React re-renders.
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const unlock = () => {
    busyRef.current = false;
    if (mountedRef.current) setBusy(false);
  };

  const handleChange = (raw: string) => {
    setText((prev) => formatGuessInput(raw, prev));
    setError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || disabled) return;
    const r = parseTLInput(text);
    if (!r.ok) {
      setError(ERRORS[r.error]);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    let result: void | Promise<unknown>;
    try {
      result = onSubmit(r.value);
    } catch (err) {
      unlock();
      throw err;
    }
    if (result && typeof (result as Promise<unknown>).then === "function") {
      (result as Promise<unknown>).then(unlock, (err) => {
        unlock();
        console.error(err);
      });
    } else {
      unlock();
    }
  };

  const off = disabled || busy;

  return (
    // Price field and button from the owner's v0 design (branch v0/guess-screen-gearbox): a dark pill with a TL end,
    // yellow when focused, and a yellow pill button.
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
      <div className="flex h-14 items-center overflow-hidden rounded-full border border-field-border bg-panel shadow-[inset_0_2px_6px_rgb(0_0_0/0.25)] transition-colors focus-within:border-yellow-400">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={strings.priceGuessLabel}
          aria-invalid={error ? true : undefined}
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          disabled={off}
          className="h-full min-w-0 flex-1 bg-transparent px-6 text-xl font-bold tabular-nums text-white caret-yellow-400 outline-none"
        />
        <span className="flex h-full items-center border-l border-hairline px-6 text-base font-bold text-indigo-200">{strings.currencyTL}</span>
      </div>
      {error && <p role="alert" className="-mt-1 px-2 text-sm font-bold text-yellow-300">{error}</p>}
      <button
        type="submit"
        disabled={off}
        className="h-14 rounded-full bg-yellow-400 text-lg font-bold text-ink shadow-[0_8px_24px_-8px_rgb(250_204_21/0.6),inset_0_1px_0_rgb(255_255_255/0.5)] transition-[transform,opacity] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 disabled:bg-panel-raised disabled:text-indigo-300 disabled:shadow-none"
      >
        {strings.tahminEt}
      </button>
    </form>
  );
}
