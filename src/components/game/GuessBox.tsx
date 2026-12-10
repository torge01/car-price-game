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
    setText(formatGuessInput(raw));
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
    <form onSubmit={submit} noValidate className="px-4 pb-4 pt-3">
      <div className="flex overflow-hidden rounded-xl border-2 border-indigo-600">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={strings.priceGuessLabel}
          aria-invalid={error ? true : undefined}
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          disabled={off}
          className="min-w-0 flex-1 px-3 py-3 text-lg font-bold outline-none"
        />
        <span className="bg-indigo-50 px-3 py-3 font-bold text-indigo-700">{strings.currencyTL}</span>
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={off}
        className="mt-2.5 w-full rounded-xl bg-indigo-600 py-3 hover:bg-indigo-700 active:bg-indigo-700 font-bold text-white disabled:opacity-60"
      >
        {strings.tahminEt}
      </button>
    </form>
  );
}
